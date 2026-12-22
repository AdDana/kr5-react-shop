// Компоненты не знают, откуда приходят товары: из JSON или с сервера.
// Для backend задайте VITE_API_URL, например http://localhost:3000/api.
const baseUrl = import.meta.env?.BASE_URL || '/';
const apiUrl = (import.meta.env?.VITE_API_URL || '').replace(/\/+$/, '');

const statuses = ['in-stock', 'preorder', 'out-of-stock'];
const textFields = [
  'name', 'category', 'shortDescription', 'description',
  'scale', 'height', 'material', 'manufacturer', 'imageBase',
];

function validateProducts(data) {
  if (!Array.isArray(data)) {
    throw new Error('Данные каталога должны быть массивом товаров. Проверьте products.json.');
  }

  const usedIds = new Set();

  return data.map((product) => {
    const id = String(product?.id ?? '');
    const validText = textFields.every((field) => (
      typeof product?.[field] === 'string' && product[field].trim().length > 0
    ));

    if (!/^[1-9]\d*$/.test(id) || usedIds.has(id) || !validText ||
        typeof product.price !== 'number' || !Number.isFinite(product.price) ||
        product.price < 0 || !statuses.includes(product.status)) {
      throw new Error('В каталоге есть товар с некорректными данными. Проверьте products.json.');
    }

    usedIds.add(id);
    return { ...product, id, featured: product.featured === true };
  });
}

export async function getProducts({ signal } = {}) {
  const url = apiUrl ? `${apiUrl}/products` : `${baseUrl}products.json`;
  let response;

  try {
    response = await fetch(url, { signal, cache: 'no-store' });
  } catch (error) {
    // При уходе со страницы React отменяет запрос. Это не ошибка каталога.
    if (error.name === 'AbortError') throw error;
    throw new Error('Не удалось загрузить товары. Проверьте соединение и нажмите «Повторить».');
  }

  if (!response.ok) {
    throw new Error(`Не удалось загрузить каталог (HTTP ${response.status}). Попробуйте ещё раз.`);
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Файл каталога содержит некорректный JSON. Проверьте products.json.');
  }

  return validateProducts(data);
}

export async function getProductById(productId, { signal } = {}) {
  const products = await getProducts({ signal });
  return products.find((product) => product.id === String(productId)) || null;
}
