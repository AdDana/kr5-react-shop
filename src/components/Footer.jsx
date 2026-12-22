import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div>
          <p>© 2026 Учебный проект. Все права защищены.</p>
          <p>Дисциплина: Фронтенд и бэкенд разработка</p>
        </div>
        <div className="site-footer__links">
          <Link to="/about">О проекте</Link>
          <span>КР №5 · React + Vite</span>
        </div>
      </div>
    </footer>
  );
}
