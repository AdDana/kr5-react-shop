export const PROMO_CODE = 'FIGURE10';

export function calculateDiscount(subtotal, code) {
  return code === PROMO_CODE ? Math.round(subtotal * 0.1 * 100) / 100 : 0;
}
