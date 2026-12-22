import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { getProducts, getProductById } from '../src/api/productsApi.js';
import { submitOrder } from '../src/api/ordersApi.js';
import { initialForm, validateOrder } from '../src/utils/formValidation.js';
import {
  formatPrice, filterProducts, getCartRows, getCartTotal, sanitizeCart, sanitizeFavorites,
} from '../src/utils/productUtils.js';
import { readStorage, writeStorage, removeStorage } from '../src/utils/storage.js';
import { calculateDiscount } from '../src/utils/cartPricing.js';
import { formatBasePrice, hasOriginalCurrencyPrice, pricingNote } from '../src/utils/productPricing.js';

const products = JSON.parse(await readFile(new URL('../public/products.json', import.meta.url), 'utf8'));
const correctForm = {
  name: 'Анна-Мария',
  email: 'anna@example.com',
  phone: '+7 (999) 123-45-67',
  productId: '1',
  comment: 'Хочу уточнить срок доставки.',
  consent: true,
};

function mockStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}

test('В каталоге 8 разных товаров с существующими идентификаторами', () => {
  assert.equal(products.length, 8);
  assert.equal(new Set(products.map((product) => product.id)).size, products.length);
  assert.ok(products.every((product) => Number.isFinite(product.price) && product.price > 0));
});

test('Цены перенесены из КР4, а статусы и валюта не меняют рублёвый расчёт', () => {
  assert.deepEqual(products.map((product) => product.price), [4290, 999999999, 11880, 9988, 12488, 9988, 8725, 10692]);
  assert.deepEqual(products.map(({ basePrice, currency }) => [basePrice, currency]), [
    [4290, 'RUB'], [999999999, 'RUB'], [22000, 'JPY'], [799, 'CNY'],
    [999, 'CNY'], [799, 'CNY'], [698, 'CNY'], [19800, 'JPY'],
  ]);
  const rates = { RUB: 1, CNY: 12.5, JPY: 0.54 };
  products.forEach((product) => assert.equal(product.price, Math.round(product.basePrice * rates[product.currency]), product.id));
  assert.equal(products.find((product) => product.id === '3').status, 'preorder');
  assert.equal(products.find((product) => product.id === '6').status, 'preorder');
  assert.equal(products.find((product) => product.id === '7').status, 'out-of-stock');
});

test('Все JPG, три WebP-размера, курсор и фон сакуры существуют локально', async () => {
  const files = products.flatMap((product) => [
    `${product.imageBase}.jpg`, ...[320, 640, 960].map((width) => `${product.imageBase}-${width}.webp`),
  ]);
  files.push('images/face-cursor-64.png', 'images/bg.jpg', 'favicon.svg');
  await Promise.all(files.map((file) => access(new URL(`../public/${file}`, import.meta.url))));
});

test('Поиск работает без учёта регистра и крайних пробелов', () => {
  assert.equal(filterProducts(products, { search: '  НЕОН  ' })[0].id, '8');
  assert.equal(filterProducts(products, { search: 'несуществующая фигурка' }).length, 0);
});

test('Фильтр категории и наличия применяется одновременно с поиском', () => {
  const found = filterProducts(products, { category: 'Диорамы', onlyAvailable: true });
  assert.deepEqual(found.map((product) => product.id), ['4', '5']);
  assert.equal(filterProducts(products, { category: 'Нендороиды', search: 'Атлет' }).length, 0);
});

test('Сортировки по цене и названию не изменяют исходный массив', () => {
  const original = products.map((product) => product.id);
  assert.equal(filterProducts(products, { sort: 'price-asc' })[0].id, '1');
  assert.equal(filterProducts(products, { sort: 'price-desc' })[0].id, '2');
  const byName = filterProducts(products, { sort: 'name-asc' });
  const reverseName = filterProducts(products, { sort: 'name-desc' });
  assert.equal(byName[0].name, 'Атлет с бабочкой');
  assert.equal(reverseName[0].id, byName.at(-1).id);
  assert.deepEqual(products.map((product) => product.id), original);
});

test('Пустой каталог возвращает пустой результат', () => {
  assert.deepEqual(filterProducts([], { search: 'тест', sort: 'price-desc' }), []);
});

test('Цена форматируется в рублях без потери копеек', () => {
  assert.match(formatPrice(1200), /1\s200\s₽/);
  assert.match(formatPrice(123.45), /123,45\s₽/);
});

test('Первая строка цены показывает исходные йены/юани, а RUB остаётся рублёвым', () => {
  const compact = (value) => value.replace(/\s+/g, '');
  assert.deepEqual(products.map((product) => compact(formatBasePrice(product))), [
    '4290₽', '999999999₽', '22000йен', '799юаней', '999юаней', '799юаней', '698юаней', '19800йен',
  ]);
  assert.deepEqual(products.map(hasOriginalCurrencyPrice), [false, false, true, true, true, true, true, true]);
  assert.match(pricingNote, /фиксированному учебному курсу/);
  assert.match(pricingNote, /Автоматического обновления курса нет/);
});

test('Отсутствующие или некорректные optional валютные поля дают обычную RUB-цену', () => {
  const variants = [
    {}, { currency: 'CNY' }, { basePrice: 20 }, { currency: 'USD', basePrice: 20 },
    { currency: 'JPY', basePrice: '2000' }, { currency: 'CNY', basePrice: -1 },
    { currency: 'CNY', basePrice: NaN }, { currency: 'JPY', basePrice: Infinity },
  ];
  variants.forEach((fields) => {
    const product = { price: 123.45, ...fields };
    assert.equal(hasOriginalCurrencyPrice(product), false);
    assert.equal(formatBasePrice(product), formatPrice(123.45));
  });
});

test('Промокод FIGURE10 даёт скидку 10% и уменьшает итог', () => {
  const subtotal = 4900 * 2;
  const discount = calculateDiscount(subtotal, 'FIGURE10');
  assert.equal(discount, 980);
  assert.equal(subtotal - discount, 8820);
});

test('Пустой или неизвестный промокод не даёт скидку', () => {
  assert.equal(calculateDiscount(4900, ''), 0);
  assert.equal(calculateDiscount(4900, 'OTHER'), 0);
  assert.equal(calculateDiscount(0, 'FIGURE10'), 0);
});

test('Скидка округляется до копеек', () => {
  assert.equal(calculateDiscount(9.99, 'FIGURE10'), 1);
  assert.equal(calculateDiscount(333.33, 'FIGURE10'), 33.33);
});

test('Корзина очищает испорченные данные, объединяет дубли и ограничивает количество', () => {
  const result = sanitizeCart([
    { productId: '1', quantity: 2 },
    { productId: 1, quantity: 3 },
    { productId: '2', quantity: 1000 },
    { productId: '3', quantity: -1 },
    { productId: '4', quantity: 1.5 },
    { productId: '5', quantity: '2' },
    { productId: '../x', quantity: 1 },
    { productId: null, quantity: 1 },
    null,
  ]);
  assert.deepEqual(result, [{ productId: '1', quantity: 5 }, { productId: '2', quantity: 99 }]);
  assert.deepEqual(sanitizeCart({}), []);
  assert.deepEqual(sanitizeCart(null), []);
});

test('Корзина считает сумму по актуальным товарам и исключает отсутствующие позиции', () => {
  const rows = getCartRows([
    { productId: '1', quantity: 2 },
    { productId: '3', quantity: 1 },
    { productId: '7', quantity: 1 },
    { productId: '999', quantity: 2 },
  ], products);
  assert.equal(rows.length, 2);
  assert.equal(getCartTotal(rows), 4290 * 2 + 11880);
  assert.equal(getCartTotal([]), 0);
});

test('99 экземпляров по 999 999 999 ₽ и FIGURE10 считаются без потери копеек', () => {
  const rows = getCartRows([{ productId: '2', quantity: 99 }], products);
  assert.equal(rows[0].quantity, 99);
  assert.equal(rows[0].total, 98999999901);
  assert.equal(getCartTotal(rows), 98999999901);
  const discount = calculateDiscount(getCartTotal(rows), 'FIGURE10');
  assert.equal(discount, 9899999990.1);
  assert.equal(getCartTotal(rows) - discount, 89099999910.9);
  const mixed = getCartRows([{ productId: '2', quantity: 999 }, { productId: '1', quantity: 1 }], products);
  assert.equal(mixed[0].quantity, 99);
  assert.equal(getCartTotal(mixed), 99000004191);
  assert.equal(getCartTotal(mixed) - calculateDiscount(getCartTotal(mixed), 'FIGURE10'), 89100003771.9);
  assert.match(formatPrice(89099999910.9), /89\s099\s999\s910,9\s₽/);
});

test('Избранное содержит только уникальные корректные идентификаторы', () => {
  assert.deepEqual(sanitizeFavorites(['1', 1, '2', null, {}, -1, 'abc']), ['1', '2']);
  assert.deepEqual(sanitizeFavorites('1'), []);
});

test('Пустая форма не проходит проверку', () => {
  const errors = validateOrder(initialForm, products);
  assert.deepEqual(Object.keys(errors).sort(), ['consent', 'email', 'name', 'phone', 'productId']);
});

test('Корректные данные и апостроф в имени проходят проверку', () => {
  assert.deepEqual(validateOrder(correctForm, products), {});
  assert.deepEqual(validateOrder({ ...correctForm, name: "O'Connor" }, products), {});
  assert.deepEqual(validateOrder({ ...correctForm, name: 'Иван Петров' }, products), {});
});

test('Ошибки имени, email, товара, согласия и длины комментария обнаруживаются', () => {
  const errors = validateOrder({
    ...correctForm, name: 'Иван2', email: 'wrong@', productId: '999',
    consent: 'true', comment: 'а'.repeat(1001),
  }, products);
  ['name', 'email', 'productId', 'consent', 'comment'].forEach((field) => assert.ok(errors[field]));
});

test('E-mail не допускает угловые скобки и неправильное расположение точек', () => {
  const rejected = [
    'a<>@example.com', 'anna@example.com>', '.anna@example.com',
    'anna.@example.com', 'anna..test@example.com', 'anna@example..com', 'anna@.example.com',
  ];
  rejected.forEach((email) => assert.ok(validateOrder({ ...correctForm, email }, products).email, email));
  ['anna.test@example.com', 'anna+test@example.com'].forEach((email) => {
    assert.equal(validateOrder({ ...correctForm, email }, products).email, undefined, email);
  });
});

test('Телефон не допускает дефис вместо начальной или конечной цифры', () => {
  ['-8 999 123-45-67', '+7 999 123-45-67-'].forEach((phone) => {
    assert.ok(validateOrder({ ...correctForm, phone }, products).phone, phone);
  });
});

test('Телефон: российский и международный форматы принимаются, ошибки отклоняются', () => {
  const accepted = ['8 (999) 123-45-67', '+7 999 123 45 67', '+31 6 12345678', '+1 202 555-0123'];
  const rejected = ['12345', 'телефон', '+7 999 123-45-67 доб. 1', '+7 (999 123-45-67', '++79991234567', '+0123456789'];
  accepted.forEach((phone) => assert.equal(validateOrder({ ...correctForm, phone }, products).phone, undefined, phone));
  rejected.forEach((phone) => assert.ok(validateOrder({ ...correctForm, phone }, products).phone, phone));
});

test('Тема «Вся корзина» разрешена на уровне валидатора', () => {
  assert.deepEqual(validateOrder({ ...correctForm, productId: 'cart' }, products), {});
});

test('API читает JSON и находит товар по параметру маршрута', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/products.json');
    assert.equal(options.cache, 'no-store');
    return { ok: true, json: async () => products };
  });
  assert.equal((await getProducts()).length, 8);
  assert.equal((await getProductById('1')).name, products[0].name);
  assert.equal(await getProductById('999'), null);
});

test('API корректно обрабатывает пустой каталог', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => [] }));
  assert.deepEqual(await getProducts(), []);
  assert.equal(await getProductById('1'), null);
});

test('API принимает прежний backend-формат без необязательных basePrice/currency', async (t) => {
  const { basePrice, currency, ...backendProduct } = products[2];
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => [backendProduct] }));
  const [result] = await getProducts();
  assert.equal(result.price, 11880);
  assert.equal(result.currency, undefined);
  assert.equal(result.basePrice, undefined);
  assert.equal(formatBasePrice(result), formatPrice(11880));
});

test('API показывает понятную ошибку HTTP', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503 }));
  await assert.rejects(getProducts(), /HTTP 503/);
});

test('API показывает понятную ошибку сети и поддерживает повторный запрос', async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    attempts += 1;
    if (attempts === 1) throw new TypeError('Failed to fetch');
    return { ok: true, json: async () => products };
  });
  await assert.rejects(getProducts(), /Не удалось загрузить товары/);
  assert.equal((await getProducts()).length, 8);
});

test('API различает неправильный JSON и неправильную структуру данных', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => { throw new SyntaxError('invalid JSON'); },
  }));
  await assert.rejects(getProducts(), /некорректный JSON/);
  fetchMock.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ products }) }));
  await assert.rejects(getProducts(), /массивом товаров/);
  fetchMock.mock.mockImplementation(async () => ({ ok: true, json: async () => [{ id: '1' }] }));
  await assert.rejects(getProducts(), /некорректными данными/);
});

test('API отклоняет повторяющиеся id и отрицательную цену', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => [products[0], products[0]] }));
  await assert.rejects(getProducts(), /некорректными данными/);
  fetchMock.mock.mockImplementation(async () => ({ ok: true, json: async () => [{ ...products[0], price: -1 }] }));
  await assert.rejects(getProducts(), /некорректными данными/);
});

test('API передаёт AbortSignal и не маскирует отмену как ошибку сети', async (t) => {
  const controller = new AbortController();
  controller.abort();
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.signal, controller.signal);
    throw new DOMException('Aborted', 'AbortError');
  });
  await assert.rejects(getProducts({ signal: controller.signal }), { name: 'AbortError' });
});

test('Имитация заявки возвращает демонстрационный номер без личных данных', async () => {
  const result = await submitOrder(correctForm);
  assert.match(result.requestNumber, /^DEMO-/);
  assert.equal(result.demo, true);
  assert.ok(Number.isFinite(Date.parse(result.submittedAt)));
  assert.equal(result.email, undefined);
});

test('Хранилище читает и сохраняет JSON, удаляет значение и переживает повреждённые данные', (t) => {
  const entries = new Map();
  mockStorage(t, {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  });
  assert.deepEqual(readStorage('cart', []), []);
  assert.equal(writeStorage('cart', [{ productId: '1', quantity: 2 }]), true);
  assert.deepEqual(readStorage('cart', []), [{ productId: '1', quantity: 2 }]);
  entries.set('cart', 'broken JSON');
  assert.deepEqual(readStorage('cart', []), []);
  assert.equal(removeStorage('cart'), true);
  assert.equal(entries.has('cart'), false);
});

test('Заблокированное localStorage не ломает приложение', (t) => {
  mockStorage(t, {
    getItem: () => { throw new Error('storage disabled'); },
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => { throw new Error('storage disabled'); },
  });
  assert.equal(readStorage('theme', 'light'), 'light');
  assert.equal(writeStorage('cart', []), false);
  assert.equal(removeStorage('cart'), false);
});
