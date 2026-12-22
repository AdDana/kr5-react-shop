import ProductCard from './ProductCard.jsx';
import StatusPanel from './StatusPanel.jsx';

export default function ProductList({ products, emptyTitle = 'Ничего не найдено', emptyText, onReset, resetLabel = 'Сбросить фильтры' }) {
  if (products.length === 0) {
    return (
      <div className="product-list-empty">
        <StatusPanel
          type="empty"
          title={emptyTitle}
          message={emptyText || 'Попробуйте изменить запрос или выбрать другую категорию.'}
        />
        {onReset && <button className="button button--secondary" type="button" onClick={onReset}>{resetLabel}</button>}
      </div>
    );
  }

  return (
    <div className="products-grid">
      {products.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  );
}
