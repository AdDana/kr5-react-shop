import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import ProductImage from '../src/components/ProductImage.jsx';
import ProductPrice from '../src/components/ProductPrice.jsx';
import { ProductsProvider } from '../src/context/ProductsContext.jsx';
import { ShopProvider } from '../src/context/ShopContext.jsx';
import { getProducts, getProductById } from '../src/api/productsApi.js';
import { submitOrder } from '../src/api/ordersApi.js';

// jsdom проверяет React-состояния и события, но НЕ рассчитывает реальную вёрстку.
// Для геометрии, загрузки изображений и ширин экрана подготовлен tests/e2e.mjs;
// его наличие не означает, что браузерные проверки были выполнены.
vi.mock('../src/api/productsApi.js', () => ({ getProducts: vi.fn(), getProductById: vi.fn() }));
vi.mock('../src/api/ordersApi.js', () => ({ submitOrder: vi.fn() }));

const products = JSON.parse(readFileSync(path.resolve(process.cwd(), 'public/products.json'), 'utf8'));
const firstProduct = products.find((product) => product.status === 'in-stock');
const secondProduct = products.find((product) => product.id !== firstProduct.id && product.status !== 'out-of-stock');
const unavailableProduct = products.find((product) => product.status === 'out-of-stock');
let errorSpy;
let warningSpy;
let mediaLists;

function renderShop(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ProductsProvider><ShopProvider><App /></ShopProvider></ProductsProvider>
    </MemoryRouter>,
  );
}

function cardIds() {
  return [...document.querySelectorAll('.product-card')].map((element) => element.dataset.productId);
}

function card(id) {
  const element = document.querySelector(`.product-card[data-product-id="${id}"]`);
  if (!element) throw new Error(`Карточка ${id} отсутствует`);
  return within(element);
}

function navigation() {
  return within(screen.getByRole('navigation', { name: 'Основная навигация' }));
}

function priceNumber(element) {
  return Number(element.textContent.replace(/[^\d,.-]/g, '').replace(',', '.'));
}

const compact = (value) => value.replace(/\s+/g, '');

async function catalogReady() {
  await waitFor(() => expect(cardIds()).toHaveLength(products.length));
}

async function fillValidForm(user, { selectProduct = true } = {}) {
  const email = await screen.findByLabelText(/^E-mail/i);
  await user.clear(screen.getByLabelText(/^Имя/));
  await user.type(screen.getByLabelText(/^Имя/), 'Анна Тестовая');
  await user.clear(email);
  await user.type(email, 'anna.test@example.com');
  await user.clear(screen.getByLabelText(/^Телефон/));
  await user.type(screen.getByLabelText(/^Телефон/), '+7 (999) 123-45-67');
  if (selectProduct) await user.selectOptions(screen.getByLabelText(/^Товар или тема заявки/), firstProduct.id);
  const consent = screen.getByRole('checkbox', { name: /Согласен на обработку/ });
  if (!consent.checked) await user.click(consent);
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  mediaLists = [];
  window.scrollTo = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: vi.fn() });
  window.matchMedia = vi.fn((query) => {
    const listeners = new Set();
    const list = {
      matches: false, media: query, onchange: null,
      addEventListener: (_event, listener) => listeners.add(listener),
      removeEventListener: (_event, listener) => listeners.delete(listener),
      dispatch(matches) {
        list.matches = matches;
        listeners.forEach((listener) => listener({ matches, media: query }));
      },
    };
    mediaLists.push(list);
    return list;
  });
  getProducts.mockReset().mockResolvedValue(products);
  getProductById.mockReset().mockImplementation(async (id) => products.find((product) => product.id === String(id)) || null);
  submitOrder.mockReset().mockResolvedValue({ requestNumber: 'DEMO-TEST', submittedAt: '2026-12-15T12:00:00Z', demo: true });
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  warningSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  vi.unstubAllEnvs();
  await act(async () => {});
  const errors = [...errorSpy.mock.calls, ...warningSpy.mock.calls];
  errorSpy.mockRestore();
  warningSpy.mockRestore();
  expect(errors, 'React не должен выдавать ошибок и предупреждений').toEqual([]);
});

describe('Каталог и маршрутизация', () => {
  it('показывает главную и переходит в каталог через Link', async () => {
    const user = userEvent.setup();
    renderShop('/');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Любимые персонажи — в вашей коллекции');
    const brand = screen.getByRole('link', { name: 'Магазин фигурок — на главную' });
    expect(brand.textContent).toContain('Коллекционные персонажи');
    expect(brand.querySelector('svg, img, .site-brand__mark')).toBeNull();
    expect(navigation().getByRole('link', { name: 'Оформить заказ' }).getAttribute('href')).toBe('/order');
    await user.click(navigation().getByRole('link', { name: 'Каталог', exact: true }));
    await catalogReady();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Каталог фигурок');
  });

  it('показывает на главной подборку 6, 8, 5 и сохраняет действия карточек', async () => {
    const user = userEvent.setup();
    renderShop('/');
    await waitFor(() => expect(cardIds()).toEqual(['6', '8', '5']));
    const product = products.find((entry) => entry.id === '6');
    await user.click(card('6').getByRole('button', { name: `В корзину: ${product.name}` }));
    await user.click(card('6').getByRole('button', { name: `Добавить в избранное: ${product.name}` }));
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([{ productId: '6', quantity: 1 }]);
    expect(JSON.parse(localStorage.getItem('kr5-favorites-v1'))).toEqual(['6']);
  });

  it('использует featured другого backend, когда прежних идентификаторов в нём нет', async () => {
    const backendProducts = products.slice(0, 3).map((product, index) => ({
      ...product, id: String(101 + index), featured: index !== 1,
    }));
    getProducts.mockResolvedValue(backendProducts);
    renderShop('/');
    await waitFor(() => expect(cardIds()).toEqual(['101', '103']));
    expect(screen.queryByRole('heading', { name: 'Подборка пока пуста' })).toBeNull();
  });

  it('показывает исходные валютные цены перед рублёвым эквивалентом без смены названий и статусов', async () => {
    renderShop('/catalog');
    await catalogReady();
    const expected = [
      ['4290₽', null], ['999999999₽', null], ['22000йен', '≈11880₽'],
      ['799юаней', '≈9988₽'], ['999юаней', '≈12488₽'], ['799юаней', '≈9988₽'],
      ['698юаней', '≈8725₽'], ['19800йен', '≈10692₽'],
    ];
    products.forEach((product, index) => {
      const element = document.querySelector(`.product-card[data-product-id="${product.id}"]`);
      const price = element.querySelector('.product-card__price');
      expect(compact(price.firstElementChild.textContent)).toBe(expected[index][0]);
      expect(price.firstElementChild.classList.contains('product-price__base')).toBe(true);
      const equivalent = price.querySelector('.product-price__rub');
      if (expected[index][1]) expect(compact(equivalent.textContent)).toBe(expected[index][1]);
      else expect(equivalent).toBeNull();
      expect(element.querySelector('h3').textContent).toBe(product.name);
      expect(element.querySelector(`.product-status--${product.status}`)).toBeTruthy();
    });
  });

  it('страница товара показывает йены и фиксированный курс, а backend без валютных полей — только RUB', async () => {
    const product = products.find((entry) => entry.id === '3');
    const view = renderShop('/catalog/3');
    await screen.findByRole('heading', { name: product.name, level: 1 });
    expect(compact(document.querySelector('.product-detail__price .product-price__base').textContent)).toBe('22000йен');
    expect(compact(document.querySelector('.product-detail__price .product-price__rub').textContent)).toBe('≈11880₽');
    expect(screen.getByText(/Автоматического обновления курса нет/)).toBeTruthy();
    view.unmount();
    const { basePrice, currency, ...backendProduct } = product;
    getProductById.mockResolvedValue(backendProduct);
    renderShop('/catalog/3');
    await screen.findByRole('heading', { name: product.name, level: 1 });
    expect(compact(document.querySelector('.product-detail__price').textContent)).toBe('11880₽');
    expect(document.querySelector('.product-detail__pricing-note')).toBeNull();
  });

  it('ищет без учёта регистра, фильтрует, сортирует и сбрасывает условия', async () => {
    const user = userEvent.setup();
    renderShop('/catalog');
    await catalogReady();
    const search = screen.getByLabelText('Поиск по названию');
    const category = screen.getByLabelText('Категория');
    const sort = screen.getByLabelText('Сортировка');
    await user.type(search, firstProduct.name.toLocaleUpperCase('ru'));
    expect(cardIds()).toEqual([firstProduct.id]);
    await user.clear(search);
    await user.type(search, 'несуществующая фигурка 7654321');
    expect(cardIds()).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Ничего не найдено' })).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Сбросить фильтры' })[0]);
    expect(cardIds()).toHaveLength(products.length);
    await user.selectOptions(category, firstProduct.category);
    expect(cardIds()).toEqual(products.filter((product) => product.category === firstProduct.category).map((product) => product.id));
    await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    await user.click(screen.getByRole('checkbox', { name: 'Только в наличии' }));
    expect(cardIds()).toEqual(products.filter((product) => product.status === 'in-stock').map((product) => product.id));
    await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    for (const [value, comparator] of [
      ['price-asc', (a, b) => a.price - b.price],
      ['price-desc', (a, b) => b.price - a.price],
      ['name-asc', (a, b) => a.name.localeCompare(b.name, 'ru')],
      ['name-desc', (a, b) => b.name.localeCompare(a.name, 'ru')],
    ]) {
      await user.selectOptions(sort, value);
      expect(cardIds(), value).toEqual([...products].sort(comparator).map((product) => product.id));
    }
  });

  it('восстанавливает категорию и сортировку из адреса страницы', async () => {
    const category = 'Диорамы';
    renderShop(`/catalog?category=${encodeURIComponent(category)}&sort=price-desc`);
    const expected = products.filter((product) => product.category === category).sort((a, b) => b.price - a.price).map((product) => product.id);
    await waitFor(() => expect(cardIds()).toEqual(expected));
    expect(screen.getByLabelText('Категория').value).toBe(category);
    expect(screen.getByLabelText('Сортировка').value).toBe('price-desc');
  });

  it('открывает товар по параметру маршрута и обрабатывает отсутствующий id', async () => {
    const view = renderShop(`/catalog/${firstProduct.id}`);
    await screen.findByRole('heading', { name: firstProduct.name, level: 1 });
    expect(getProductById).toHaveBeenCalledWith(firstProduct.id, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    view.unmount();
    renderShop('/catalog/999');
    expect(await screen.findByRole('heading', { name: 'Товар не найден', level: 1 })).toBeTruthy();
  });

  it('открывает 404 для неизвестного маршрута', async () => {
    renderShop('/unknown-page');
    await waitFor(() => expect(screen.getByRole('main').textContent).toMatch(/404/));
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
  });

  it('показывает загрузку, HTTP-ошибку и позволяет повторить запрос', async () => {
    let rejectLoad;
    getProducts.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectLoad = reject; }));
    renderShop('/catalog');
    expect(screen.getByRole('heading', { name: /Загружаем фигурки/ })).toBeTruthy();
    await act(async () => rejectLoad(new Error('Каталог временно недоступен (HTTP 503).')));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/HTTP 503/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Повторить загрузку' }));
    await catalogReady();
    expect(getProducts).toHaveBeenCalledTimes(2);
  });

  it('показывает пустой каталог и повторную загрузку без ошибки React', async () => {
    getProducts.mockResolvedValueOnce([]);
    renderShop('/catalog');
    expect(await screen.findByRole('heading', { name: 'Каталог пока пуст' })).toBeTruthy();
    expect(cardIds()).toHaveLength(0);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Повторить загрузку' }));
    await catalogReady();
  });
});

describe('Навигация, корзина и избранное', () => {
  it('ссылка перехода к содержимому сохраняет маршрут HashRouter и переводит фокус в main', async () => {
    window.history.replaceState(null, '', '/kr5-react-shop/#/catalog');
    render(
      <HashRouter>
        <ProductsProvider><ShopProvider><App /></ShopProvider></ProductsProvider>
      </HashRouter>,
    );
    await catalogReady();
    const main = screen.getByRole('main');
    const skip = screen.getByRole('link', { name: 'Перейти к содержимому' });
    act(() => skip.focus());
    expect(document.activeElement).toBe(skip);
    await userEvent.setup().click(skip);
    expect(window.location.pathname).toBe('/kr5-react-shop/');
    expect(window.location.hash).toBe('#/catalog');
    expect(document.activeElement).toBe(main);
    expect(main.scrollIntoView).toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Каталог фигурок');
  });

  it('BrowserRouter с basename сохраняет подпапку при переходе из каталога в заявку', async () => {
    window.history.replaceState(null, '', '/kr5-react-shop/catalog');
    render(
      <BrowserRouter basename="/kr5-react-shop">
        <ProductsProvider><ShopProvider><App /></ShopProvider></ProductsProvider>
      </BrowserRouter>,
    );
    await catalogReady();
    const link = navigation().getByRole('link', { name: 'Оформить заказ' });
    expect(link.getAttribute('href')).toBe('/kr5-react-shop/order');
    await userEvent.setup().click(link);
    expect(window.location.pathname).toBe('/kr5-react-shop/order');
    expect(await screen.findByLabelText(/^Товар или тема заявки/)).toBeTruthy();
  });

  it('открывает бургер, закрывает Escape, внешним нажатием, при переходе и изменении matchMedia', async () => {
    const user = userEvent.setup();
    renderShop('/');
    const toggle = screen.getByRole('button', { name: 'Меню', exact: true });
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{Escape}');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
    await user.click(toggle);
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await user.click(toggle);
    act(() => mediaLists.forEach((list) => list.dispatch(true)));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await user.click(toggle);
    await user.click(navigation().getByRole('link', { name: 'Каталог', exact: true }));
    await catalogReady();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('добавляет товар дважды, меняет количество, считает скидку и удаляет товар', async () => {
    const user = userEvent.setup();
    renderShop('/catalog');
    await catalogReady();
    const add = card(firstProduct.id).getByRole('button', { name: `В корзину: ${firstProduct.name}` });
    await user.click(add);
    await user.click(add);
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([{ productId: firstProduct.id, quantity: 2 }]);
    await user.click(navigation().getByRole('link', { name: /Корзина/ }));
    const quantity = screen.getByRole('spinbutton', { name: `Количество ${firstProduct.name}` });
    expect(quantity.value).toBe('2');
    fireEvent.change(quantity, { target: { value: '3' } });
    expect(quantity.value).toBe('3');
    expect(priceNumber(screen.getByTestId('cart-total'))).toBe(firstProduct.price * 3);
    await user.type(screen.getByLabelText('Промокод'), 'FIGURE10');
    await user.click(screen.getByRole('button', { name: 'Применить' }));
    expect(priceNumber(screen.getByTestId('cart-total'))).toBe(firstProduct.price * 3 * 0.9);
    expect(localStorage.getItem('kr5-promo-v1')).toBe(JSON.stringify('FIGURE10'));
    await user.click(screen.getByRole('button', { name: `Удалить ${firstProduct.name}` }));
    expect(screen.getByRole('heading', { name: 'Корзина пока пуста' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([]);
  });

  it('восстанавливает корзину и избранное после повторного монтирования', async () => {
    const user = userEvent.setup();
    const view = renderShop('/catalog');
    await catalogReady();
    await user.click(card(firstProduct.id).getByRole('button', { name: `В корзину: ${firstProduct.name}` }));
    await user.click(card(secondProduct.id).getByRole('button', { name: `Добавить в избранное: ${secondProduct.name}` }));
    view.unmount();
    renderShop('/favorites');
    await waitFor(() => expect(cardIds()).toEqual([secondProduct.id]));
    await user.click(card(secondProduct.id).getByRole('button', { name: `Убрать из избранного: ${secondProduct.name}` }));
    expect(cardIds()).toHaveLength(0);
    await user.click(navigation().getByRole('link', { name: /Корзина/ }));
    expect(screen.getByRole('spinbutton', { name: `Количество ${firstProduct.name}` }).value).toBe('1');
  });

  it('99 дорогих фигурок: ограничение количества, FIGURE10, одинаковый итог корзины и заявки', async () => {
    const expensive = products.find((product) => product.id === '2');
    expect(expensive.price).toBe(999999999);
    localStorage.setItem('kr5-cart-v1', JSON.stringify([
      { productId: '2', quantity: 98 }, { productId: '1', quantity: 1 },
    ]));
    const user = userEvent.setup();
    renderShop('/cart');
    const quantity = await screen.findByRole('spinbutton', { name: `Количество ${expensive.name}` });
    await user.click(screen.getByRole('button', { name: `Увеличить количество ${expensive.name}` }));
    expect(quantity.value).toBe('99');
    expect(screen.getByRole('button', { name: `Увеличить количество ${expensive.name}` }).disabled).toBe(true);
    fireEvent.change(quantity, { target: { value: '1000' } });
    expect(quantity.value).toBe('99');
    expect(priceNumber(screen.getByTestId('cart-total'))).toBe(99000004191);
    await user.type(screen.getByLabelText('Промокод'), 'FIGURE10');
    await user.click(screen.getByRole('button', { name: 'Применить' }));
    expect(priceNumber(screen.getByTestId('cart-total'))).toBe(89100003771.9);
    await user.click(screen.getByRole('link', { name: 'Подготовить заявку' }));
    await fillValidForm(user, { selectProduct: false });
    expect(screen.getByLabelText(/^Товар или тема заявки/).value).toBe('cart');
    expect(priceNumber(document.querySelector('.order-summary__price'))).toBe(89100003771.9);
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(await screen.findByRole('heading', { name: 'Заявка успешно подготовлена' })).toBeTruthy();
    expect(submitOrder).toHaveBeenCalledWith(expect.objectContaining({
      productId: 'cart', promoCode: 'FIGURE10',
      items: [{ productId: '2', quantity: 99 }, { productId: '1', quantity: 1 }],
    }));
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([]);
    expect(localStorage.getItem('kr5-promo-v1')).toBeNull();
  });

  it('не добавляет отсутствующий товар в корзину', async () => {
    const user = userEvent.setup();
    renderShop('/catalog');
    await catalogReady();
    const button = card(unavailableProduct.id).getByRole('button', { name: `В корзину: ${unavailableProduct.name}` });
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([]);
  });

  it('переносит повреждённое и заблокированное хранилище без падения приложения', async () => {
    localStorage.setItem('kr5-cart-v1', '{broken-json');
    localStorage.setItem('kr5-favorites-v1', '{}');
    const view = renderShop('/cart');
    expect(await screen.findByRole('heading', { name: 'Корзина пока пуста' })).toBeTruthy();
    view.unmount();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
    renderShop('/catalog');
    await catalogReady();
    const user = userEvent.setup();
    await user.click(card(firstProduct.id).getByRole('button', { name: `В корзину: ${firstProduct.name}` }));
    await user.click(navigation().getByRole('link', { name: /Корзина/ }));
    expect(screen.getByRole('spinbutton', { name: `Количество ${firstProduct.name}` }).value).toBe('1');
    expect(screen.getByText(/Хранилище браузера недоступно/)).toBeTruthy();
  });
});

describe('Необязательные валютные поля и пути изображений', () => {
  it.each([
    ['отсутствуют', {}],
    ['валюта без исходной цены', { currency: 'CNY' }],
    ['цена строкой', { currency: 'JPY', basePrice: '2000' }],
    ['неизвестная валюта', { currency: 'USD', basePrice: 20 }],
    ['отрицательная цена', { currency: 'CNY', basePrice: -1 }],
  ])('ProductPrice: поля %s не ломают обычную рублёвую цену', (_label, fields) => {
    const { container } = render(<ProductPrice product={{ price: 123.45, ...fields }} className="test-price" />);
    expect(compact(container.textContent)).toBe('123,45₽');
    expect(container.querySelector('.product-price__rub')).toBeNull();
    expect(container.querySelector('.product-price.test-price')).toBeTruthy();
  });

  it('ProductImage сохраняет BASE_URL, JPG, три WebP-размера, alt и исходные размеры', () => {
    vi.stubEnv('BASE_URL', '/kr5-react-shop/');
    const { container } = render(<ProductImage product={firstProduct} large eager />);
    const image = container.querySelector('img');
    expect(image.getAttribute('src')).toBe(`/kr5-react-shop/${firstProduct.imageBase}.jpg`);
    expect(image.getAttribute('alt')).toContain(firstProduct.name);
    expect(image.getAttribute('width')).toBe('960');
    expect(image.getAttribute('height')).toBe('1152');
    expect(image.getAttribute('loading')).toBe('eager');
    const source = container.querySelector('source');
    expect(source.getAttribute('type')).toBe('image/webp');
    for (const width of [320, 640, 960]) {
      expect(source.getAttribute('srcset')).toContain(`/kr5-react-shop/${firstProduct.imageBase}-${width}.webp ${width}w`);
    }
    expect(source.getAttribute('sizes')).toBeTruthy();
  });
});

describe('Controlled-форма заявки', () => {
  it('показывает ошибки пустой формы и не вызывает отправку', async () => {
    renderShop('/order');
    const submit = await screen.findByRole('button', { name: 'Подготовить заявку' });
    await userEvent.setup().click(submit);
    expect(document.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThanOrEqual(5);
    expect(screen.getByRole('alert').textContent).toMatch(/Проверьте выделенные поля/);
    expect(submitOrder).not.toHaveBeenCalled();
  });

  it('не пропускает неправильный e-mail, телефон и несуществующий товар', async () => {
    const user = userEvent.setup();
    renderShop('/order?product=999');
    await screen.findByLabelText(/^Имя/);
    await user.type(screen.getByLabelText(/^Имя/), 'Анна');
    await user.type(screen.getByLabelText(/^E-mail/i), 'wrong-address');
    await user.type(screen.getByLabelText(/^Телефон/), '123');
    await user.click(screen.getByRole('checkbox', { name: /Согласен на обработку/ }));
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(screen.getByLabelText(/^E-mail/i).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText(/^Телефон/).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText(/^Товар или тема заявки/).getAttribute('aria-invalid')).toBe('true');
    expect(submitOrder).not.toHaveBeenCalled();
  });

  it('сохраняет черновик по согласию, не восстанавливает consent и очищает после успеха', async () => {
    const user = userEvent.setup();
    let view = renderShop('/order');
    await fillValidForm(user);
    await user.type(screen.getByLabelText(/^Комментарий/), 'Учебная заявка');
    expect(localStorage.getItem('kr5-order-draft-v1')).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Сохранять черновик на этом устройстве' }));
    const draft = JSON.parse(localStorage.getItem('kr5-order-draft-v1'));
    expect(draft.email).toBe('anna.test@example.com');
    expect(draft.consent).not.toBe(true);
    view.unmount();
    view = renderShop('/order');
    expect((await screen.findByLabelText(/^E-mail/i)).value).toBe('anna.test@example.com');
    expect(screen.getByRole('checkbox', { name: /Согласен на обработку/ }).checked).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: /Согласен на обработку/ }));
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(await screen.findByRole('heading', { name: 'Заявка успешно подготовлена' })).toBeTruthy();
    expect(submitOrder).toHaveBeenCalledWith(expect.objectContaining({ productId: firstProduct.id, consent: true, email: 'anna.test@example.com' }));
    expect(localStorage.getItem('kr5-order-draft-v1')).toBeNull();
    view.unmount();
    renderShop('/order');
    expect((await screen.findByLabelText(/^E-mail/i)).value).toBe('');
  });

  it('удаляет черновик при отключении сохранения и ручной очистке', async () => {
    const user = userEvent.setup();
    renderShop('/order');
    await fillValidForm(user);
    const checkbox = screen.getByRole('checkbox', { name: 'Сохранять черновик на этом устройстве' });
    await user.click(checkbox);
    expect(localStorage.getItem('kr5-order-draft-v1')).not.toBeNull();
    await user.click(checkbox);
    expect(localStorage.getItem('kr5-order-draft-v1')).toBeNull();
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Очистить форму' }));
    expect(screen.getByLabelText(/^Имя/).value).toBe('');
    expect(localStorage.getItem('kr5-order-draft-v1')).toBeNull();
  });

  it('показывает состояние отправки и восстанавливает форму после ошибки mock-слоя', async () => {
    let rejectSend;
    submitOrder.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectSend = reject; }));
    const user = userEvent.setup();
    renderShop('/order');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    const sendingButton = screen.getByRole('button', { name: 'Подготавливаем…' });
    expect(sendingButton.closest('fieldset').disabled).toBe(true);
    await act(async () => rejectSend(new Error('Временная ошибка демонстрации.')));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Временная ошибка демонстрации.');
    expect(screen.getByLabelText(/^E-mail/i).value).toBe('anna.test@example.com');
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(await screen.findByRole('heading', { name: 'Заявка успешно подготовлена' })).toBeTruthy();
  });

  it('оформляет всю корзину и после успеха очищает её вместе с промокодом', async () => {
    localStorage.setItem('kr5-cart-v1', JSON.stringify([{ productId: firstProduct.id, quantity: 2 }]));
    localStorage.setItem('kr5-promo-v1', JSON.stringify('FIGURE10'));
    const user = userEvent.setup();
    renderShop('/order?product=cart');
    await fillValidForm(user, { selectProduct: false });
    expect(screen.getByLabelText(/^Товар или тема заявки/).value).toBe('cart');
    expect(screen.getByText(/Включена скидка по промокоду/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(await screen.findByRole('heading', { name: 'Заявка успешно подготовлена' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('kr5-cart-v1'))).toEqual([]);
    expect(localStorage.getItem('kr5-promo-v1')).toBeNull();
  });

  it('не оформляет пустую корзину из параметра URL', async () => {
    const user = userEvent.setup();
    renderShop('/order?product=cart');
    await fillValidForm(user, { selectProduct: false });
    await user.click(screen.getByRole('button', { name: 'Подготовить заявку' }));
    expect(screen.getByLabelText(/^Товар или тема заявки/).getAttribute('aria-invalid')).toBe('true');
    expect(submitOrder).not.toHaveBeenCalled();
  });
});
