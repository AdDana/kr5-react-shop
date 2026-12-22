import { Link } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle.js';

export default function NotFoundPage() {
  usePageTitle('Страница не найдена');
  return (
    <div className="container page-section empty-page">
      <p className="error-code" aria-hidden="true">404</p>
      <h1>Страница не найдена</h1>
      <p>Кажется, эта полка пока пуста. Адрес не существует или был указан с ошибкой.</p>
      <div className="button-row"><Link className="button button--primary" to="/catalog">В каталог</Link><Link className="button button--secondary" to="/">На главную</Link></div>
    </div>
  );
}
