import { Link } from 'react-router-dom';
import { useProducts } from '../context/ProductsContext.jsx';
import { useShop } from '../context/ShopContext.jsx';
import ProductList from '../components/ProductList.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import usePageTitle from '../hooks/usePageTitle.js';

export default function FavoritesPage() {
  usePageTitle('Избранное');
  const { products, loading, error, reload } = useProducts();
  const { favorites } = useShop();
  const selected = products.filter((product) => favorites.includes(product.id));
  return (
    <div className="container page-section">
      <header className="page-heading"><p className="eyebrow">Не потерять то самое</p><h1>Избранное</h1><p>Сохранённые фигурки остаются в этом браузере после обновления страницы.</p></header>
      {loading ? <StatusPanel type="loading" /> : error
        ? <StatusPanel type="error" message={error} onRetry={reload} />
        : <ProductList products={selected} emptyTitle="Здесь будут ваши любимые фигурки" emptyText="Нажмите на сердечко в карточке товара — и фигурка появится здесь." />}
      <Link className="button button--secondary section-link" to="/catalog">Вернуться к коллекции</Link>
    </div>
  );
}
