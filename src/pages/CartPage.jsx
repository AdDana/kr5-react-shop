import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../context/ProductsContext.jsx';
import { useShop } from '../context/ShopContext.jsx';
import ProductImage from '../components/ProductImage.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import Icon from '../components/Icon.jsx';
import { getCartRows, getCartTotal, formatPrice } from '../utils/productUtils.js';
import { readStorage, writeStorage, removeStorage } from '../utils/storage.js';
import { calculateDiscount, PROMO_CODE } from '../utils/cartPricing.js';
import { hasOriginalCurrencyPrice, formatBasePrice, pricingNote } from '../utils/productPricing.js';
import usePageTitle from '../hooks/usePageTitle.js';

export default function CartPage() {
  usePageTitle('Корзина');
  const { products, loading, error, reload } = useProducts();
  const { cart, updateQuantity, removeFromCart, clearCart } = useShop();
  const [promo, setPromo] = useState(() => readStorage('kr5-promo-v1', '') === PROMO_CODE ? PROMO_CODE : '');
  const [promoInput, setPromoInput] = useState(promo);
  const [promoMessage, setPromoMessage] = useState('');
  const rows = getCartRows(cart, products);
  const subtotal = getCartTotal(rows);
  const discount = calculateDiscount(subtotal, promo);

  function applyPromo(event) {
    event.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (code !== PROMO_CODE) {
      setPromoMessage('Такого промокода нет. Для демонстрации используйте FIGURE10.');
      return;
    }
    setPromo(code);
    writeStorage('kr5-promo-v1', code);
    setPromoMessage('Промокод применён: скидка 10%.');
  }

  function resetPromo() {
    setPromo('');
    setPromoInput('');
    setPromoMessage('Промокод удалён.');
    removeStorage('kr5-promo-v1');
  }

  return (
    <div className="container page-section">
      <header className="page-heading"><h1>Корзина</h1><p>Изменяйте количество и смотрите итог. Оплаты нет — только учебная заявка.</p></header>
      {loading ? <StatusPanel type="loading" /> : error
        ? <StatusPanel type="error" message={error} onRetry={reload} />
        : !rows.length ? <div className="empty-page"><Icon name="bag" size={42} /><h2>Корзина пока пуста</h2><p>Найдите фигурку по настроению и добавьте её сюда.</p><Link className="button button--primary" to="/catalog">Перейти в каталог</Link>{cart.length > 0 && <button className="button button--quiet" onClick={clearCart}>Удалить недоступные позиции</button>}</div>
        : <div className="cart-layout">
          <section aria-label="Товары в корзине">
            {cart.length > rows.length && <p className="inline-note">Часть сохранённых товаров больше недоступна и не включена в расчёт.</p>}
            <div className="cart-items">
              {rows.map(({ product, quantity, total }) => (
                <article className="cart-item" data-product-id={product.id} key={product.id}>
                  <Link className="cart-item__image" to={`/catalog/${product.id}`}><ProductImage product={product} /></Link>
                  <div className="cart-item__info">
                    <p className="eyebrow">{product.category}</p>
                    <h2><Link to={`/catalog/${product.id}`}>{product.name}</Link></h2>
                    <p className="muted">{formatPrice(product.price)} за штуку</p>
                    {hasOriginalCurrencyPrice(product) && <p className="muted small">Исходная цена: {formatBasePrice(product)}</p>}
                    {product.status === 'preorder' && <p className="product-status product-status--preorder">Предзаказ</p>}
                    <button className="remove-button" type="button" aria-label={`Удалить ${product.name}`} onClick={() => removeFromCart(product.id)}>Удалить</button>
                  </div>
                  <div className="cart-item__bottom">
                    <div className="quantity-control">
                      <button type="button" aria-label={`Уменьшить количество ${product.name}`} disabled={quantity <= 1} onClick={() => updateQuantity(product.id, quantity - 1)}><Icon name="minus" size={16} /></button>
                      <input type="number" min="1" max="99" value={quantity} aria-label={`Количество ${product.name}`} onChange={(event) => updateQuantity(product.id, event.target.value)} />
                      <button type="button" aria-label={`Увеличить количество ${product.name}`} disabled={quantity >= 99} onClick={() => updateQuantity(product.id, quantity + 1)}><Icon name="plus" size={16} /></button>
                    </div>
                    <strong className="cart-item__total">{formatPrice(total)}</strong>
                  </div>
                </article>
              ))}
            </div>
            <button type="button" className="button button--quiet section-link" onClick={() => { clearCart(); resetPromo(); }}>Очистить корзину</button>
          </section>
          <aside className="cart-summary">
            <h2>Итого</h2>
            <dl><div><dt>Товары ({rows.reduce((sum, item) => sum + item.quantity, 0)})</dt><dd>{formatPrice(subtotal)}</dd></div>
              <div><dt>Скидка {promo ? '10%' : ''}</dt><dd>−{formatPrice(discount)}</dd></div>
              <div className="cart-summary__total"><dt>Сумма заявки</dt><dd data-testid="cart-total">{formatPrice(subtotal - discount)}</dd></div></dl>
            {rows.some(({ product }) => hasOriginalCurrencyPrice(product)) && <p className="rate-status">{pricingNote}</p>}
            <form className="promo-form" onSubmit={applyPromo}>
              <label htmlFor="promo">Промокод</label>
              <div><input id="promo" value={promoInput} onChange={(event) => setPromoInput(event.target.value)} placeholder="FIGURE10" maxLength={30} /><button className="button button--secondary" type="submit">Применить</button></div>
              <p className="small muted">Учебный промокод FIGURE10 даёт скидку 10%.</p>
              {promoMessage && <p role="status" className="small">{promoMessage}</p>}
              {promo && <button type="button" className="remove-button" onClick={resetPromo}>Убрать промокод</button>}
            </form>
            <Link className="button button--primary full-width" to="/order?product=cart">Подготовить заявку <Icon name="arrow-right" size={18} /></Link>
            <p className="small muted">Это учебный проект. Реальное списание денег и оформление доставки не выполняются.</p>
          </aside>
        </div>}
    </div>
  );
}
