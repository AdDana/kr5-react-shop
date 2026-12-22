import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';

// Запуск: npm run build, затем npm run test:e2e.
// Проверяем именно готовую сборку, а не только сервер разработки.
// Для подпапки/hash задайте одинаковые VITE_BASE_PATH и VITE_ROUTER_MODE
// при сборке и запуске теста. Нужен заранее установленный Chromium.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverOrigin = 'http://127.0.0.1:4175';
const deploymentName = (process.env.VITE_BASE_PATH || '/').replace(/^\/+|\/+$/g, '');
const baseURL = `${serverOrigin}/${deploymentName ? `${deploymentName}/` : ''}`;
const hashRouter = process.env.VITE_ROUTER_MODE === 'hash';
const products = JSON.parse(await readFile(path.join(root, 'public/products.json'), 'utf8'));
const widths = [320, 360, 430, 639, 640, 767, 768, 959, 960, 1024, 1049, 1050, 1159, 1160, 1200, 1440, 1920];
const routes = ['/', '/catalog', '/catalog/1', '/catalog/999', '/order', '/cart', '/favorites', '/about', '/unknown-page'];
const screenshotDirectory = process.env.KR5_SCREENSHOT_DIR || path.join(os.tmpdir(), 'kr5-shop-e2e-screenshots');
const storageKeys = ['kr5-cart-v1', 'kr5-favorites-v1', 'kr5-promo-v1', 'kr5-order-draft-v1', 'kr5-save-draft-v1'];
const consoleErrors = [];
let checks = 0;
let browser;
let serverOutput = '';

const server = spawn(process.execPath, [
  path.join(root, 'node_modules/vite/bin/vite.js'),
  'preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort',
], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', (chunk) => { serverOutput += chunk.toString(); });
server.stderr.on('data', (chunk) => { serverOutput += chunk.toString(); });

function pass(message) {
  checks += 1;
  console.log(`PASS ${message}`);
}

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Preview не запустился: ${serverOutput}`);
    try {
      const response = await fetch(baseURL);
      if (response.ok) return;
    } catch { /* Сервер ещё запускается. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Preview не отвечает: ${serverOutput}`);
}

function collectErrors(page, { networkErrorExpected = false } = {}) {
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return;
    const text = message.text();
    if (networkErrorExpected && /Failed to load resource|ERR_FAILED|503/.test(text)) return;
    consoleErrors.push(text);
  });
}

function routeURL(route) {
  return hashRouter ? `${baseURL}#${route}` : `${baseURL}${route.replace(/^\//, '')}`;
}

async function open(page, route) {
  await page.goto(routeURL(route), { waitUntil: 'networkidle' });
}

async function cardIds(page) {
  return page.locator('.product-card').evaluateAll((cards) => cards.map((card) => card.dataset.productId));
}

function productCard(page, id) {
  return page.locator(`.product-card[data-product-id="${id}"]`);
}

function addButton(card) {
  return card.getByRole('button', { name: /корзин/i });
}

async function checkImagesAndOverflow(page, label) {
  const report = await page.evaluate(async () => {
    await Promise.all([...document.images].map(async (image) => {
      image.loading = 'eager';
      try { await image.decode(); } catch { /* Проверка ниже покажет повреждённый файл. */ }
    }));
    const images = [...document.querySelectorAll('.product-media img')];
    const escaped = images.filter((image) => {
      const parent = image.closest('.product-media').getBoundingClientRect();
      const rect = image.getBoundingClientRect();
      return rect.left < parent.left - 1 || rect.top < parent.top - 1 ||
        rect.right > parent.right + 1 || rect.bottom > parent.bottom + 1;
    }).map((image) => image.src);
    const cropped = images.filter((image) => getComputedStyle(image).objectFit !== 'contain').map((image) => image.src);
    const clippedPrices = [...document.querySelectorAll('.product-price, .cart-item__total, .cart-summary dd, .order-summary__price')]
      .filter((element) => element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.textContent);
    return {
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      broken: [...document.images].filter((image) => image.naturalWidth === 0).map((image) => image.src),
      escaped,
      cropped,
      clippedPrices,
    };
  });
  assert.ok(report.documentWidth <= report.viewportWidth + 1,
    `${label}: страница шире экрана (${report.documentWidth} > ${report.viewportWidth})`);
  assert.deepEqual(report.broken, [], `${label}: изображения не загружены`);
  assert.deepEqual(report.escaped, [], `${label}: изображение вышло из контейнера`);
  assert.deepEqual(report.cropped, [], `${label}: изображение обрезается вместо contain`);
  assert.deepEqual(report.clippedPrices, [], `${label}: длинная цена вышла за ширину своего блока`);
}

async function waitForStored(page, key, expected) {
  await page.waitForFunction(({ storageKey, value }) => {
    return localStorage.getItem(storageKey) === JSON.stringify(value);
  }, { storageKey: key, value: expected });
}

async function resetStorage(page) {
  await page.evaluate((keys) => keys.forEach((key) => localStorage.removeItem(key)), storageKeys);
  await page.reload({ waitUntil: 'networkidle' });
}

try {
  await waitForServer();
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}),
    args: ['--no-sandbox'],
  });
  await mkdir(screenshotDirectory, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  collectErrors(page);

  // Полная матрица адаптивности, включая ширины около переключений меню.
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    for (const route of routes) {
      await open(page, route);
      assert.equal(await page.locator('main h1').count(), 1, `${route}: ожидается один основной заголовок`);
      await checkImagesAndOverflow(page, `${route} @ ${width}px`);
      if (route === '/' || route === '/catalog') {
        const columns = await page.locator('.products-grid').first().evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(/\s+/).length);
        assert.equal(columns, width >= 1050 ? 3 : width >= 640 ? 2 : 1, `${route}: число колонок при ${width}px`);
      }
      if (route === '/catalog') {
        const tracks = await page.locator('.catalog-layout').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(/\s+/).length);
        assert.equal(tracks, width >= 960 ? 2 : 1, `Панель фильтров при ${width}px`);
      }
      if ([360, 768, 1440].includes(width) && ['/', '/catalog', '/catalog/1'].includes(route)) {
        const name = route === '/' ? 'home' : route.slice(1).replaceAll('/', '-');
        await page.screenshot({ path: path.join(screenshotDirectory, `${name}-${width}.png`), fullPage: true });
      }
      pass(`размеры и изображения ${route} @ ${width}px`);
    }
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, '/catalog/1');
  assert.ok((await page.locator('main h1').innerText()).includes(products[0].name));
  await page.reload({ waitUntil: 'networkidle' });
  assert.ok((await page.locator('main h1').innerText()).includes(products[0].name));
  await open(page, '/catalog/999');
  assert.match(await page.locator('main').innerText(), /Товар не найден/i);
  await open(page, '/unknown-page');
  assert.match(await page.locator('main').innerText(), /404/);
  pass('прямые ссылки, перезагрузка, отсутствующий товар и 404');

  await open(page, '/');
  assert.equal(await page.locator('main h1').innerText(), 'Любимые персонажи — в вашей коллекции');
  assert.deepEqual(await cardIds(page), ['6', '8', '5']);
  assert.match(await page.locator('.site-brand').innerText(), /Коллекционные персонажи/);
  assert.equal(await page.locator('.site-brand svg, .site-brand img, .site-brand__mark').count(), 0);
  assert.match(await page.locator('.hero').evaluate((element) => getComputedStyle(element).backgroundImage), /bg\.jpg/);
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await page.locator('header').getByRole('link', { name: 'Каталог', exact: true }).click();
  await page.waitForURL(routeURL('/catalog'));
  await page.locator('.product-card').first().waitFor();
  assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin, 'Link должен переключать страницу без перезагрузки документа');
  pass('SPA-навигация не перезагружает документ');

  const search = page.getByLabel('Поиск по названию', { exact: true });
  const category = page.getByLabel('Категория', { exact: true });
  const sort = page.getByLabel('Сортировка', { exact: true });
  const available = page.getByLabel('Только в наличии', { exact: true });
  const reset = page.getByRole('button', { name: /Сбросить/ }).first();
  assert.equal(await page.locator('.product-card').count(), products.length);
  await search.fill(products[0].name.toLocaleLowerCase('ru'));
  assert.deepEqual(await cardIds(page), [products[0].id]);
  await search.fill('этого товара точно не существует 98765');
  assert.equal(await page.locator('.product-card').count(), 0);
  assert.match(await page.locator('main').innerText(), /не найден|ничего|нет товаров/i);
  await reset.click();
  assert.equal(await page.locator('.product-card').count(), products.length);
  const selectedCategory = products[0].category;
  await category.selectOption({ label: selectedCategory });
  assert.deepEqual(await cardIds(page), products.filter((product) => product.category === selectedCategory).map((product) => product.id));
  await reset.click();
  await available.check();
  assert.deepEqual(await cardIds(page), products.filter((product) => product.status === 'in-stock').map((product) => product.id));
  await reset.click();
  for (const [value, comparator] of [
    ['price-asc', (a, b) => a.price - b.price],
    ['price-desc', (a, b) => b.price - a.price],
    ['name-asc', (a, b) => a.name.localeCompare(b.name, 'ru')],
    ['name-desc', (a, b) => b.name.localeCompare(a.name, 'ru')],
  ]) {
    await sort.selectOption(value);
    assert.deepEqual(await cardIds(page), [...products].sort(comparator).map((product) => product.id), value);
  }
  await reset.click();
  pass('поиск, пустое состояние, категория, наличие, четыре сортировки и сброс');

  const compact = (value) => value.replace(/\s+/g, '');
  const formatRub = (value) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
  for (const product of products) {
    const card = productCard(page, product.id);
    const foreign = ['CNY', 'JPY'].includes(product.currency);
    const expectedBase = foreign
      ? `${new Intl.NumberFormat('ru-RU').format(product.basePrice)} ${product.currency === 'JPY' ? 'йен' : 'юаней'}`
      : formatRub(product.price);
    assert.equal(compact(await card.locator('.product-price__base').innerText()), compact(expectedBase));
    if (foreign) assert.equal(compact(await card.locator('.product-price__rub').innerText()), compact(`≈ ${formatRub(product.price)}`));
    else assert.equal(await card.locator('.product-price__rub').count(), 0);
  }
  pass('исходные валютные цены перед рублёвым эквивалентом; RUB без повторной строки');

  const catalogURL = page.url();
  await page.locator('.skip-link').focus();
  await page.locator('.skip-link').click();
  assert.equal(page.url(), catalogURL, 'Skip-link не должен заменять маршрут, включая hash-режим');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');
  pass('skip-link сохраняет BrowserRouter/HashRouter маршрут и подпапку');

  await page.setViewportSize({ width: 360, height: 900 });
  await open(page, '/');
  const menu = page.locator('header button[aria-controls]');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click();
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click();
  await page.locator('main h1').click();
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click();
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('header button[aria-controls]')).display === 'none');
  assert.ok(await page.locator('header').getByRole('link', { name: 'Каталог', exact: true }).isVisible());
  await page.setViewportSize({ width: 360, height: 900 });
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click();
  await page.locator('header').getByRole('link', { name: 'Каталог', exact: true }).click();
  await page.waitForURL(routeURL('/catalog'));
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  pass('бургер: открытие, Escape, внешнее нажатие, переход и изменение ширины');

  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, '/catalog');
  await resetStorage(page);
  const firstProduct = products.find((product) => product.status === 'in-stock');
  const secondProduct = products.find((product) => product.id !== firstProduct.id && product.status !== 'out-of-stock');
  await addButton(productCard(page, firstProduct.id)).click();
  await addButton(productCard(page, firstProduct.id)).click();
  await waitForStored(page, 'kr5-cart-v1', [{ productId: firstProduct.id, quantity: 2 }]);
  const unavailable = products.find((product) => product.status === 'out-of-stock');
  assert.ok(await addButton(productCard(page, unavailable.id)).isDisabled(), 'Недоступный товар нельзя добавить в корзину');
  await productCard(page, secondProduct.id).locator('button[aria-pressed]').click();
  await waitForStored(page, 'kr5-favorites-v1', [secondProduct.id]);
  await open(page, '/favorites');
  assert.deepEqual(await cardIds(page), [secondProduct.id]);
  await page.reload({ waitUntil: 'networkidle' });
  assert.deepEqual(await cardIds(page), [secondProduct.id]);
  await productCard(page, secondProduct.id).locator('button[aria-pressed]').click();
  assert.equal(await page.locator('.product-card').count(), 0);
  pass('избранное: добавление, перезагрузка, удаление и пустое состояние');

  await open(page, '/cart');
  const cartItem = page.locator(`.cart-item[data-product-id="${firstProduct.id}"]`);
  const quantity = cartItem.getByRole('spinbutton');
  assert.equal(await quantity.inputValue(), '2');
  await quantity.fill('3');
  await quantity.press('Tab');
  await waitForStored(page, 'kr5-cart-v1', [{ productId: firstProduct.id, quantity: 3 }]);
  const digits = (value) => Number(value.replace(/[^\d,.-]/g, '').replace(',', '.'));
  assert.equal(digits(await page.getByTestId('cart-total').innerText()), firstProduct.price * 3);
  const promoInput = page.getByLabel(/Промокод/i);
  await promoInput.fill('FIGURE10');
  await page.getByRole('button', { name: /Применить/ }).click();
  assert.equal(digits(await page.getByTestId('cart-total').innerText()), firstProduct.price * 3 - Math.round(firstProduct.price * 3 * 0.1 * 100) / 100);
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('.cart-item').getByRole('spinbutton').inputValue(), '3');
  await page.locator('.cart-item').getByRole('button', { name: /Удалить/ }).click();
  assert.equal(await page.locator('.cart-item').count(), 0);
  assert.match(await page.locator('main').innerText(), /корзина.*пуста/i);
  pass('корзина: количество, сумма, промокод, перезагрузка и удаление');

  await page.evaluate(() => {
    localStorage.setItem('kr5-cart-v1', JSON.stringify([{ productId: '2', quantity: 99 }, { productId: '1', quantity: 1 }]));
    localStorage.removeItem('kr5-promo-v1');
  });
  // Hash-переход может не перемонтировать ShopProvider: явно перечитываем fixture.
  await page.reload({ waitUntil: 'networkidle' });
  await open(page, '/cart');
  assert.equal(digits(await page.getByTestId('cart-total').innerText()), 99000004191);
  const expensive = products.find((product) => product.id === '2');
  assert.equal(await page.getByRole('spinbutton', { name: `Количество ${expensive.name}` }).inputValue(), '99');
  assert.ok(await page.getByRole('button', { name: `Увеличить количество ${expensive.name}` }).isDisabled());
  await page.getByLabel('Промокод', { exact: true }).fill('FIGURE10');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  for (const width of [320, 360, 430, 640, 959, 960, 1049, 1050, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await open(page, '/cart');
    assert.equal(digits(await page.getByTestId('cart-total').innerText()), 89100003771.9);
    await checkImagesAndOverflow(page, `99 дорогих фигурок: корзина @ ${width}px`);
    await open(page, '/order?product=cart');
    assert.equal(digits(await page.locator('.order-summary__price').innerText()), 89100003771.9);
    await checkImagesAndOverflow(page, `99 дорогих фигурок: заявка @ ${width}px`);
  }
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(digits(await page.locator('.order-summary__price').innerText()), 89100003771.9);
  await resetStorage(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  pass('99×999999999 ₽ плюс Nendoroid: FIGURE10, корзина/заявка и длинные суммы на девяти ширинах');

  await open(page, '/order');
  const form = page.locator('main form');
  const nameInput = form.getByLabel(/^Имя/);
  const emailInput = form.getByLabel(/^E-mail/i);
  const phoneInput = form.getByLabel(/^Телефон/);
  const productInput = form.getByLabel(/^Товар или тема заявки/);
  const commentInput = form.getByLabel(/^Комментарий/);
  const consent = form.locator('input[name="consent"]');
  const saveDraft = form.getByLabel(/Сохранять черновик/);
  const submit = form.getByRole('button', { name: /Подготовить заявку|Отправить заявку/ });
  await submit.click();
  assert.ok(await form.locator('[aria-invalid="true"]').count() >= 5, 'Пустая форма должна показать ошибки обязательных полей');
  await nameInput.fill('Анна Тестовая');
  await emailInput.fill('ошибочный-email');
  await phoneInput.fill('123');
  await productInput.selectOption(firstProduct.id);
  await consent.check();
  await submit.click();
  assert.equal(await emailInput.getAttribute('aria-invalid'), 'true');
  assert.equal(await phoneInput.getAttribute('aria-invalid'), 'true');
  await emailInput.fill('anna.test@example.com');
  await phoneInput.fill('+7 (999) 123-45-67');
  await commentInput.fill('Проверка учебной заявки, не отправлять реальные данные.');
  await saveDraft.check();
  await page.waitForFunction(() => localStorage.getItem('kr5-order-draft-v1')?.includes('anna.test@example.com'));
  const savedDraft = await page.evaluate(() => JSON.parse(localStorage.getItem('kr5-order-draft-v1')));
  assert.notEqual(savedDraft.consent, true, 'Согласие нельзя автоматически восстанавливать из черновика');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await emailInput.inputValue(), 'anna.test@example.com');
  assert.equal(await consent.isChecked(), false);
  await consent.check();
  await submit.click();
  await page.getByRole('status').filter({ hasText: /заявк/i }).waitFor();
  await page.waitForFunction(() => localStorage.getItem('kr5-order-draft-v1') === null);
  assert.equal(await page.locator('main form').count(), 0, 'После успешной подготовки показывается результат вместо формы');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await emailInput.inputValue(), '', 'Отправленный черновик не должен восстанавливаться');
  pass('форма: пустые поля, неверные e-mail/телефон, черновик, согласие и успешная mock-отправка');

  // У каждого сценария данных отдельный контекст, чтобы не смешивать кэш и состояние.
  const loadingContext = await browser.newContext();
  const loadingPage = await loadingContext.newPage();
  collectErrors(loadingPage);
  let releaseLoad;
  const pendingLoad = new Promise((resolve) => { releaseLoad = resolve; });
  await loadingPage.route('**/products.json', async (route) => {
    await pendingLoad;
    await route.fulfill({ json: products }).catch(() => {});
  });
  try {
    await loadingPage.goto(routeURL('/catalog'), { waitUntil: 'domcontentloaded' });
    await loadingPage.getByRole('status').filter({ hasText: /Загруж/i }).waitFor();
  } finally {
    releaseLoad();
  }
  await loadingPage.locator('.product-card').first().waitFor();
  assert.equal(await loadingPage.locator('.product-card').count(), products.length);
  await loadingContext.close();
  pass('видимое состояние загрузки и последующий каталог');

  const errorContext = await browser.newContext();
  const errorPage = await errorContext.newPage();
  collectErrors(errorPage, { networkErrorExpected: true });
  await errorPage.route('**/products.json', (route) => route.fulfill({ status: 503, body: 'Temporary unavailable' }));
  await open(errorPage, '/catalog');
  await errorPage.getByRole('alert').waitFor();
  assert.equal(await errorPage.locator('.product-card').count(), 0);
  await errorPage.unroute('**/products.json');
  await errorPage.getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await errorPage.locator('.product-card').first().waitFor();
  assert.equal(await errorPage.locator('.product-card').count(), products.length);
  await errorContext.close();
  pass('HTTP-ошибка и восстановление кнопкой повторной загрузки');

  for (const [label, body, expectsError] of [
    ['пустой JSON-массив', '[]', false],
    ['повреждённый JSON', '{broken-json', true],
    ['неверная структура данных', '{"products":null}', true],
  ]) {
    const dataContext = await browser.newContext();
    const dataPage = await dataContext.newPage();
    collectErrors(dataPage);
    await dataPage.route('**/products.json', (route) => route.fulfill({ contentType: 'application/json', body }));
    await open(dataPage, '/catalog');
    assert.equal(await dataPage.locator('.product-card').count(), 0);
    if (expectsError) await dataPage.getByRole('alert').waitFor();
    else assert.match(await dataPage.locator('main').innerText(), /не найден|ничего|пока пуст|пока нет|нет товаров/i);
    await dataContext.close();
    pass(label);
  }

  const backendContext = await browser.newContext();
  const backendPage = await backendContext.newPage();
  collectErrors(backendPage);
  const backendProducts = products.map(({ currency, basePrice, ...product }) => product);
  await backendPage.route('**/products.json', (route) => route.fulfill({ json: backendProducts }));
  await open(backendPage, '/catalog');
  assert.equal(await backendPage.locator('.product-card').count(), products.length);
  assert.equal(await backendPage.locator('.product-price__rub').count(), 0);
  await open(backendPage, '/catalog/3');
  assert.equal(compact(await backendPage.locator('.product-detail__price').innerText()), compact(formatRub(products.find((product) => product.id === '3').price)));
  assert.equal(await backendPage.locator('.product-detail__pricing-note').count(), 0);
  await backendContext.close();
  pass('backend без optional валютных полей сохраняет каталог и страницу товара');

  const corruptedContext = await browser.newContext();
  await corruptedContext.addInitScript((keys) => {
    keys.forEach((key) => localStorage.setItem(key, '{broken-json'));
  }, storageKeys);
  const corruptedPage = await corruptedContext.newPage();
  collectErrors(corruptedPage);
  await open(corruptedPage, '/cart');
  assert.match(await corruptedPage.locator('main').innerText(), /корзина.*пуста/i);
  await open(corruptedPage, '/favorites');
  assert.equal(await corruptedPage.locator('.product-card').count(), 0);
  await open(corruptedPage, '/order');
  assert.equal(await corruptedPage.getByLabel(/^E-mail/i).inputValue(), '');
  await corruptedContext.close();
  pass('повреждённое localStorage не ломает корзину, избранное и форму');

  const blockedContext = await browser.newContext();
  await blockedContext.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      Storage.prototype[method] = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
    }
  });
  const blockedPage = await blockedContext.newPage();
  collectErrors(blockedPage);
  await open(blockedPage, '/catalog');
  await addButton(productCard(blockedPage, firstProduct.id)).click();
  await blockedPage.locator('header').getByRole('link', { name: /Корзина/ }).click();
  await blockedPage.waitForURL(routeURL('/cart'));
  assert.equal(await blockedPage.locator('.cart-item').count(), 1);
  await blockedContext.close();
  pass('при недоступном localStorage корзина продолжает работать в памяти');

  assert.deepEqual(consoleErrors, [], 'В браузере появились ошибки или предупреждения');
  pass('консоль всех обычных маршрутов и ошибок данных чистая');
  console.log(`\nУспешно: ${checks} проверок; адаптивность: ${routes.length} маршрутов × ${widths.length} ширин.`);
  console.log(`Снимки для визуальной проверки: ${screenshotDirectory}`);
  await context.close();
} finally {
  await browser?.close();
  server.kill();
}
