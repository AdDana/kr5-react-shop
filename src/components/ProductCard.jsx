import { Link } from 'react-router-dom';
import { useShop } from '../context/ShopContext.jsx';
import Icon from './Icon.jsx';
import ProductImage from './ProductImage.jsx';
import ProductPrice from './ProductPrice.jsx';

const statusLabels = {
  'in-stock': 'В наличии',
  preorder: 'Предзаказ',
  'out-of-stock': 'Нет в наличии',
};

export default function ProductCard({ product }) {
  const { addToCart, favorites, toggleFavorite } = useShop();
  const isFavorite = favorites.includes(product.id);
  const unavailable = product.status === 'out-of-stock';

  return (
    <article className="product-card" data-product-id={product.id}>
      <div className="product-card__media">
        <Link className="product-card__image-link" to={`/catalog/${product.id}`} aria-label={`Подробнее: ${product.name}`}>
          <ProductImage product={product} />
        </Link>
        <button
          type="button"
          className={`favorite-button${isFavorite ? ' is-selected' : ''}`}
          aria-label={`${isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}: ${product.name}`}
          aria-pressed={isFavorite}
          onClick={() => toggleFavorite(product.id)}
        >
          <Icon name="heart" size={21} />
        </button>
      </div>
      <div className="product-card__body">
        <p className="product-card__category">{product.category}</p>
        <h3 className="product-card__title"><Link to={`/catalog/${product.id}`}>{product.name}</Link></h3>
        <p className={`product-status product-status--${product.status}`}>{statusLabels[product.status]}</p>
        <p className="product-card__description">{product.shortDescription}</p>
        <ProductPrice product={product} className="product-card__price" />
        <div className="product-card__actions">
          <Link className="button button--secondary" to={`/catalog/${product.id}`}>Подробнее</Link>
          <button
            type="button"
            className="button button--primary"
            disabled={unavailable}
            aria-label={`В корзину: ${product.name}`}
            onClick={() => addToCart(product)}
          >
            <Icon name="plus" size={17} />
            <span>{unavailable ? 'Нет в наличии' : 'В корзину'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
