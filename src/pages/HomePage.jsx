import { Link } from 'react-router-dom';
import { useProducts } from '../context/ProductsContext.jsx';
import ProductList from '../components/ProductList.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import Icon from '../components/Icon.jsx';
import usePageTitle from '../hooks/usePageTitle.js';
import { hasOriginalCurrencyPrice, pricingNote } from '../utils/productPricing.js';

export default function HomePage() {
  usePageTitle('Главная');
  const { products, loading, error, reload } = useProducts();
  const featuredIds = ['6', '8', '5'];
  const previousSelection = featuredIds
    .map((id) => products.find((product) => product.id === id))
    .filter(Boolean);
  // Сохраняем подборку прошлых работ; у другого API используем его featured.
  const featuredProducts = [
    ...previousSelection,
    ...products.filter((product) => product.featured && !featuredIds.includes(product.id)),
  ].slice(0, 3);

  return (
    <div className="container home-page">
      <section className="hero">
        <div className="hero__content">
          <span className="hero__badge">Учебный проект • 2026</span>
          <h1>Любимые персонажи — в вашей коллекции</h1>
          <p className="hero__lead">Коллекционные фигурки, предзаказы и специальные выпуски. Выбирайте персонажа и знакомьтесь с деталями товара на любом устройстве.</p>
          <div className="hero__actions">
            <Link className="button button--primary" to="/catalog">Смотреть каталог</Link>
            <Link className="button button--secondary" to="/order">Оформить заявку</Link>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="advantages-title">
        <h2 id="advantages-title">Почему удобно выбирать у нас</h2>
        <div className="benefits">
          <article className="benefit"><h3>Каталог без лишних переходов</h3><p>Поиск и фильтры помогают быстро выбрать фигурку.</p></article>
          <article className="benefit"><h3>Прозрачные характеристики</h3><p>Описание, размер и наличие собраны на странице товара.</p></article>
          <article className="benefit"><h3>Удобный просмотр с телефона</h3><p>Изображения сохраняют пропорции на небольшом экране.</p></article>
          <article className="benefit"><h3>Простая форма заявки</h3><p>Добавьте товары в корзину и заполните контактные данные.</p></article>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <div><h2>Популярные товары</h2></div>
          <Link className="text-link" to="/catalog">Весь каталог <Icon name="arrow-right" size={18} /></Link>
        </div>
        {!loading && !error && featuredProducts.some(hasOriginalCurrencyPrice) && <p className="rate-status">{pricingNote}</p>}
        {loading ? <StatusPanel type="loading" /> : error
          ? <StatusPanel type="error" message={error} onRetry={reload} />
          : <ProductList products={featuredProducts}
              emptyTitle="Подборка пока пуста" emptyText="Новые фигурки появятся здесь после обновления каталога." />}
      </section>

      <section className="section collection-banner">
        <div><h2>Категории фигурок</h2><p className="muted">Перейдите сразу к нужному разделу каталога.</p></div>
        <div className="category-links">
          {['Нендороиды', 'Масштабные фигурки', 'Диорамы'].map((category) => (
            <Link key={category} to={`/catalog?category=${encodeURIComponent(category)}`}>{category}<Icon name="arrow-right" size={18} /></Link>
          ))}
        </div>
      </section>
    </div>
  );
}
