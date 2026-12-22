import { formatPrice } from '../utils/productUtils.js';
import { formatBasePrice, hasOriginalCurrencyPrice } from '../utils/productPricing.js';

export default function ProductPrice({ product, className = '' }) {
  const showEquivalent = hasOriginalCurrencyPrice(product);

  return (
    <p className={`product-price ${className}`.trim()}>
      <span className="product-price__base">{formatBasePrice(product)}</span>
      {showEquivalent && <>{' '}<span className="product-price__rub">≈ {formatPrice(product.price)}</span></>}
    </p>
  );
}
