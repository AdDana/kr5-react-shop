import { useSearchParams } from 'react-router-dom';
import { useProducts } from '../context/ProductsContext.jsx';
import CatalogControls from '../components/CatalogControls.jsx';
import ProductList from '../components/ProductList.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import { filterProducts } from '../utils/productUtils.js';
import { hasOriginalCurrencyPrice, pricingNote } from '../utils/productPricing.js';
import usePageTitle from '../hooks/usePageTitle.js';

export default function CatalogPage() {
  usePageTitle('Каталог');
  const { products, loading, error, reload } = useProducts();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') || '';
  const allowedSorts = ['default', 'price-asc', 'price-desc', 'name-asc', 'name-desc'];
  const sort = allowedSorts.includes(params.get('sort')) ? params.get('sort') : 'default';
  const onlyAvailable = params.get('stock') === '1';
  const categories = [...new Set(products.map((product) => product.category))];
  const category = categories.includes(params.get('category')) ? params.get('category') : 'all';
  const visibleProducts = filterProducts(products, { search, category, sort, onlyAvailable });

  function changeFilter(key, value) {
    const next = new URLSearchParams(params);
    if (!value || value === 'all' || value === 'default') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  function resetFilters() {
    setParams({}, { replace: true });
  }

  return (
    <div className="container page-section">
      <header className="page-heading">
        <h1>Каталог фигурок</h1>
        <p>Выберите категорию, найдите любимого персонажа и добавьте фигурку в корзину.</p>
      </header>
      {loading ? <StatusPanel type="loading" /> : error
        ? <StatusPanel type="error" message={error} onRetry={reload} />
        : <div className="catalog-layout">
          <CatalogControls search={search} category={category} sort={sort} onlyAvailable={onlyAvailable}
            categories={categories}
            onSearchChange={(value) => changeFilter('search', value)}
            onCategoryChange={(value) => changeFilter('category', value)}
            onSortChange={(value) => changeFilter('sort', value)}
            onAvailabilityChange={(value) => changeFilter('stock', value ? '1' : '')}
            onReset={resetFilters} />
          <div className="catalog-results">
            <div className="catalog-meta">
              <p role="status" aria-live="polite">Найдено: <strong>{visibleProducts.length}</strong> из {products.length}</p>
              <span>Учебный каталог</span>
            </div>
            {products.some(hasOriginalCurrencyPrice) && <p className="rate-status">{pricingNote}</p>}
            <ProductList products={visibleProducts}
              emptyTitle={products.length ? 'Ничего не найдено' : 'Каталог пока пуст'}
              emptyText={products.length ? 'Попробуйте другое название или сбросьте фильтры.' : 'В источнике данных пока нет товаров. Можно повторить загрузку.'}
              onReset={products.length ? resetFilters : reload}
              resetLabel={products.length ? 'Сбросить фильтры' : 'Повторить загрузку'} />
          </div>
        </div>}
    </div>
  );
}
