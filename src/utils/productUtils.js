const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPrice(price) {
  return priceFormatter.format(price);
}

export function filterProducts(products, {
  search = '', category = 'all', sort = 'default', onlyAvailable = false,
} = {}) {
  const query = search.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
  const filtered = products.filter((product) => {
    const name = product.name.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
    return name.includes(query) &&
      (category === 'all' || product.category === category) &&
      (!onlyAvailable || product.status === 'in-stock');
  });

  // sort() меняет массив. filtered — новая копия, исходные товары не изменяются.
  if (sort === 'price-asc') filtered.sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') filtered.sort((a, b) => b.price - a.price);
  if (sort === 'name-asc') filtered.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  if (sort === 'name-desc') filtered.sort((a, b) => b.name.localeCompare(a.name, 'ru'));
  return filtered;
}

function validId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
}

export function sanitizeCart(value) {
  if (!Array.isArray(value)) return [];
  const items = new Map();

  value.forEach((item) => {
    if (!validId(item?.productId) || !Number.isInteger(item.quantity) || item.quantity < 1) return;
    const productId = String(item.productId);
    const previousQuantity = items.get(productId) || 0;
    items.set(productId, Math.min(99, previousQuantity + item.quantity));
  });

  return Array.from(items, ([productId, quantity]) => ({ productId, quantity }));
}

export function sanitizeFavorites(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(validId).map(String))];
}

export function getCartRows(cart, products) {
  return sanitizeCart(cart).flatMap((item) => {
    const product = products.find((entry) => String(entry.id) === item.productId);
    if (!product || product.status === 'out-of-stock') return [];
    const total = Math.round(product.price * 100) * item.quantity / 100;
    return [{ product, quantity: item.quantity, total }];
  });
}

export function getCartTotal(rows) {
  return rows.reduce((total, row) => total + Math.round(row.total * 100), 0) / 100;
}
