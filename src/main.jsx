import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App.jsx';
import { ProductsProvider } from './context/ProductsContext.jsx';
import { ShopProvider } from './context/ShopContext.jsx';
import './index.css';
import './components.css';
import './App.css';

// Обычные адреса для локальной работы; hash-режим — только для GitHub Pages.
const Router = import.meta.env.VITE_ROUTER_MODE === 'hash' ? HashRouter : BrowserRouter;
const routerProps = Router === BrowserRouter
  ? { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' }
  : {};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Router {...routerProps}>
      <ProductsProvider>
        <ShopProvider>
          <App />
        </ShopProvider>
      </ProductsProvider>
    </Router>
  </React.StrictMode>,
);
