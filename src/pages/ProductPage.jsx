import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getProductById } from '../api/productsApi.js';
import { useShop } from '../context/ShopContext.jsx';
import ProductImage from '../components/ProductImage.jsx';
import ProductPrice from '../components/ProductPrice.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import Icon from '../components/Icon.jsx';
import { hasOriginalCurrencyPrice, pricingNote } from '../utils/productPricing.js';
import usePageTitle from '../hooks/usePageTitle.js';

const statusLabels = { 'in-stock': 'В наличии', preorder: 'Предзаказ', 'out-of-stock': 'Нет в наличии' };

export default function ProductPage() {
  const { productId } = useParams();
  const { addToCart, favorites, toggleFavorite } = useShop();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  usePageTitle(product?.name || 'Товар');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProduct(null);
    setError('');
    getProductById(productId, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setProduct(result); })
      .catch((cause) => { if (cause.name !== 'AbortError') setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [productId, retry]);

  return (
    <div className="container page-section">
      <Link to="/catalog" className="back-link"><Icon name="arrow-left" size={18} />Назад в каталог</Link>
      {loading ? <StatusPanel type="loading" title="Загружаем фигурку" /> : error
        ? <StatusPanel type="error" message={error} onRetry={() => setRetry((value) => value + 1)} />
        : !product ? <section className="empty-page"><p className="eyebrow">Такого товара нет в коллекции</p><h1>Товар не найден</h1><p>Проверьте адрес или выберите другую фигурку в каталоге.</p><Link className="button button--primary" to="/catalog">Открыть каталог</Link></section>
        : <article className="product-detail">
          <div className="product-detail__visual"><ProductImage product={product} large eager /></div>
          <div className="product-detail__info">
            <p className="eyebrow">{product.category}</p>
            <h1>{product.name}</h1>
            <p className={`product-status product-status--${product.status}`}>{statusLabels[product.status]}</p>
            <p className="product-detail__description">{product.description}</p>
            <ProductPrice product={product} className="product-detail__price" />
            {hasOriginalCurrencyPrice(product) && <p className="muted small product-detail__pricing-note">{pricingNote}</p>}
            <p className="muted small">Учебная цена. Реальная продажа не производится.</p>
            <div className="button-row product-detail__actions">
              <button className="button button--primary" type="button" disabled={product.status === 'out-of-stock'} onClick={() => addToCart(product)}><Icon name="bag" />В корзину</button>
              <button className="button button--secondary" type="button" aria-pressed={favorites.includes(product.id)} onClick={() => toggleFavorite(product.id)}><Icon name="heart" />{favorites.includes(product.id) ? 'В избранном' : 'В избранное'}</button>
            </div>
            <Link className="text-link" to={`/order?product=${product.id}`}>{product.status === 'out-of-stock' ? 'Уточнить наличие' : 'Подготовить заявку на эту фигурку'} <Icon name="arrow-right" size={18} /></Link>
            <dl className="specifications">
              <div><dt>Коллекция</dt><dd>{product.manufacturer}</dd></div>
              <div><dt>Масштаб</dt><dd>{product.scale}</dd></div>
              <div><dt>Высота</dt><dd>{product.height}</dd></div>
              <div><dt>Материал</dt><dd>{product.material}</dd></div>
            </dl>
            {product.status === 'preorder' && <p className="inline-note">Это предзаказ: наличие и срок выпуска требуют уточнения. Здесь можно только подготовить демонстрационную заявку.</p>}
          </div>
        </article>}
    </div>
  );
}
