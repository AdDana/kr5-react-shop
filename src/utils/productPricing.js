import { formatPrice } from './productUtils.js';

const currencyLabels = { CNY: 'юаней', JPY: 'йен' };
const basePriceFormatter = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
});

// В КР5 нет запроса курса: price — сохранённый рублёвый эквивалент из JSON.
export const pricingNote = 'Рублёвый эквивалент рассчитан по фиксированному учебному курсу: 1 CNY = 12,5 ₽; 1 JPY = 0,54 ₽. Автоматического обновления курса нет.';

export function hasOriginalCurrencyPrice(product) {
  return Boolean(product &&
    (product.currency === 'CNY' || product.currency === 'JPY') &&
    Number.isFinite(product.basePrice) && product.basePrice >= 0);
}

export function formatBasePrice(product) {
  // Поля basePrice/currency необязательны для будущего backend.
  // Если их нет или они некорректны, показываем обычную цену в рублях.
  if (!hasOriginalCurrencyPrice(product)) return formatPrice(product.price);
  return `${basePriceFormatter.format(product.basePrice)} ${currencyLabels[product.currency]}`;
}
