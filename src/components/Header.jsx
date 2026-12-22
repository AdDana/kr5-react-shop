import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useShop } from '../context/ShopContext.jsx';
import Icon from './Icon.jsx';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { cartCount, favorites } = useShop();
  const headerRef = useRef(null);
  const toggleRef = useRef(null);
  const location = useLocation();

  // Закрываем мобильное меню после перехода на другую страницу.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    function handleResize(event) {
      if (event.matches) setMenuOpen(false);
    }
    desktop.addEventListener('change', handleResize);
    return () => desktop.removeEventListener('change', handleResize);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    function handleKey(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    }
    function handleOutsideClick(event) {
      if (!headerRef.current?.contains(event.target)) setMenuOpen(false);
    }

    document.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handleOutsideClick);
    };
  }, [menuOpen]);

  function navClass({ isActive }) {
    return `site-nav__link${isActive ? ' is-active' : ''}`;
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="container site-header__inner">
        <Link className="site-brand" to="/" aria-label="Магазин фигурок — на главную">
          <span className="site-brand__text">
            <strong>МАГАЗИН ФИГУРОК</strong>
            <span>Коллекционные персонажи</span>
          </span>
        </Link>

        <button
          className="menu-toggle"
          type="button"
          ref={toggleRef}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
          <span className="sr-only">{menuOpen ? 'Закрыть' : 'Меню'}</span>
        </button>

        <nav
          id="primary-navigation"
          className={`site-nav${menuOpen ? ' is-open' : ''}`}
          aria-label="Основная навигация"
          onClick={(event) => {
            if (event.target.closest('a')) setMenuOpen(false);
          }}
        >
          <NavLink to="/" end className={navClass}>Главная</NavLink>
          <NavLink to="/catalog" className={navClass}>Каталог</NavLink>
          <NavLink to="/favorites" className={navClass}>
            <Icon name="heart" size={18} />
            <span>Избранное</span>
            {favorites.length > 0 && <span className="nav-count">{favorites.length}</span>}
          </NavLink>
          <NavLink to="/cart" className={navClass}>
            <Icon name="bag" size={18} />
            <span>Корзина</span>
            <span className="nav-count" aria-label={`Товаров в корзине: ${cartCount}`}>{cartCount}</span>
          </NavLink>
          <NavLink to="/order" className={navClass}>Оформить заказ</NavLink>
          <NavLink to="/about" className={navClass}>О магазине</NavLink>
        </nav>
      </div>
    </header>
  );
}
