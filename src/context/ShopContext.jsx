import { createContext, useContext, useEffect, useState } from 'react';
import { readStorage, writeStorage } from '../utils/storage.js';
import { sanitizeCart, sanitizeFavorites } from '../utils/productUtils.js';

const ShopContext = createContext(null);

export function ShopProvider({ children }) {
  // Сохраняются только идентификаторы и количество, а не старые цены.
  const [cart, setCart] = useState(() => sanitizeCart(readStorage('kr5-cart-v1', [])));
  const [favorites, setFavorites] = useState(() => sanitizeFavorites(readStorage('kr5-favorites-v1', [])));
  const [notice, setNotice] = useState('');
  const [storageWarning, setStorageWarning] = useState(false);

  useEffect(() => {
    if (writeStorage('kr5-cart-v1', cart) === false) setStorageWarning(true);
  }, [cart]);
  useEffect(() => {
    if (writeStorage('kr5-favorites-v1', favorites) === false) setStorageWarning(true);
  }, [favorites]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  function addToCart(product) {
    if (product.status === 'out-of-stock') return;
    const existing = cart.find((item) => item.productId === product.id);
    if (existing?.quantity >= 99) {
      setNotice('Максимум 99 штук одного товара.');
      return;
    }
    setCart((items) => {
      const found = items.find((item) => item.productId === product.id);
      if (found) return items.map((item) => item.productId === product.id
        ? { ...item, quantity: Math.min(item.quantity + 1, 99) } : item);
      return [...items, { productId: product.id, quantity: 1 }];
    });
    setNotice(`«${product.name}» добавлен в корзину`);
  }

  function updateQuantity(productId, quantity) {
    const value = Number(quantity);
    if (!Number.isFinite(value)) return;
    const safeQuantity = Math.min(99, Math.max(1, Math.trunc(value)));
    setCart((items) => items.map((item) => item.productId === productId
      ? { ...item, quantity: safeQuantity } : item));
  }

  function removeFromCart(productId) {
    setCart((items) => items.filter((item) => item.productId !== productId));
    setNotice('Товар удалён из корзины');
  }

  function clearCart() {
    setCart([]);
  }

  function toggleFavorite(productId) {
    setFavorites((ids) => ids.includes(productId)
      ? ids.filter((id) => id !== productId) : [...ids, productId]);
  }

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  return (
    <ShopContext.Provider value={{ cart, cartCount, favorites, addToCart,
      updateQuantity, removeFromCart, clearCart, toggleFavorite }}>
      {children}
      <div className="toast" role="status" aria-live="polite" aria-atomic="true">
        {notice && <span>{notice}</span>}
      </div>
      {storageWarning && <p className="storage-warning" role="status">
        Хранилище браузера недоступно. Корзина работает, но не сохранится после обновления.
      </p>}
    </ShopContext.Provider>
  );
}

export function useShop() {
  return useContext(ShopContext);
}
