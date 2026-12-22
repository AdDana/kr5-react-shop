import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useProducts } from '../context/ProductsContext.jsx';
import { useShop } from '../context/ShopContext.jsx';
import { initialForm, validateOrder } from '../utils/formValidation.js';
import { readStorage, writeStorage, removeStorage } from '../utils/storage.js';
import { getCartRows, getCartTotal, formatPrice } from '../utils/productUtils.js';
import { calculateDiscount } from '../utils/cartPricing.js';
import { hasOriginalCurrencyPrice, pricingNote } from '../utils/productPricing.js';
import { submitOrder } from '../api/ordersApi.js';
import FormField from '../components/FormField.jsx';
import StatusPanel from '../components/StatusPanel.jsx';
import Icon from '../components/Icon.jsx';
import usePageTitle from '../hooks/usePageTitle.js';

const DRAFT_KEY = 'kr5-order-draft-v1';
const SAVE_KEY = 'kr5-save-draft-v1';

function readDraft(requestedProduct) {
  const values = { ...initialForm };
  if (readStorage(SAVE_KEY, false) === true) {
    const saved = readStorage(DRAFT_KEY, {});
    // Не доверяем данным хранилища и никогда не восстанавливаем согласие.
    for (const key of ['name', 'email', 'phone', 'productId', 'comment']) {
      if (typeof saved?.[key] === 'string') values[key] = saved[key].slice(0, 1000);
    }
  }
  if (requestedProduct) values.productId = requestedProduct;
  return values;
}

export default function OrderPage() {
  usePageTitle('Оформление заказа');
  const [params] = useSearchParams();
  const requestedProduct = params.get('product') || '';
  const { products, loading, error, reload } = useProducts();
  const { cart, clearCart } = useShop();
  const [values, setValues] = useState(() => readDraft(requestedProduct));
  const [errors, setErrors] = useState({});
  const [saveDraft, setSaveDraft] = useState(() => readStorage(SAVE_KEY, false) === true);
  const [draftWarning, setDraftWarning] = useState('');
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState(null);
  const rows = getCartRows(cart, products);
  const selectedProduct = products.find((product) => product.id === values.productId);
  const fromCart = values.productId === 'cart';
  const subtotal = fromCart ? getCartTotal(rows) : (selectedProduct?.price || 0);
  const discount = fromCart ? calculateDiscount(subtotal, readStorage('kr5-promo-v1', '')) : 0;

  useEffect(() => {
    if (requestedProduct) setValues((current) => ({ ...current, productId: requestedProduct }));
  }, [requestedProduct]);

  useEffect(() => {
    writeStorage(SAVE_KEY, saveDraft);
    if (!saveDraft || success) {
      removeStorage(DRAFT_KEY);
      return;
    }
    const { consent, ...draft } = values;
    if (!Object.values(draft).some(Boolean)) {
      removeStorage(DRAFT_KEY);
      return;
    }
    if (writeStorage(DRAFT_KEY, draft) === false) {
      setDraftWarning('Браузер запретил сохранение черновика. Форму всё равно можно отправить в демонстрационном режиме.');
    }
  }, [values, saveDraft, success]);

  function changeField(event) {
    const { name, type, value, checked } = event.target;
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setErrors((current) => ({ ...current, [name]: '' }));
    setSubmitError('');
  }

  function fieldProps(name) {
    return {
      id: `order-${name}`, name, value: values[name], onChange: changeField,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `order-${name}-error` : undefined,
    };
  }

  function clearDraft() {
    setValues({ ...initialForm });
    setErrors({});
    setSubmitError('');
    setSuccess(null);
    removeStorage(DRAFT_KEY);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    const nextErrors = validateOrder(values, products);
    if (values.productId === 'cart' && rows.length === 0) {
      nextErrors.productId = 'Корзина пуста. Добавьте фигурку или выберите отдельный товар.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => document.getElementById(`order-${Object.keys(nextErrors)[0]}`)?.focus());
      return;
    }

    setSending(true);
    setSubmitError('');
    try {
      // Mock: имитация задержки без передачи личных данных на сервер.
      const items = fromCart
        ? rows.map(({ product, quantity }) => ({ productId: product.id, quantity }))
        : [{ productId: values.productId, quantity: 1 }];
      const result = await submitOrder({
        ...values, name: values.name.trim(), email: values.email.trim(), items,
        promoCode: fromCart ? readStorage('kr5-promo-v1', '') : '',
      });
      setSuccess(result);
      removeStorage(DRAFT_KEY);
      if (values.productId === 'cart') {
        clearCart();
        removeStorage('kr5-promo-v1');
      }
      setValues({ ...initialForm });
      requestAnimationFrame(() => document.getElementById('order-success')?.focus());
    } catch (cause) {
      setSubmitError(cause.message || 'Не удалось подготовить заявку. Попробуйте ещё раз.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="container page-section">
      <header className="page-heading"><h1>Оформление заказа</h1><p>Заполните данные для демонстрации формы. В этом проекте заявка не отправляется продавцу и деньги не списываются.</p></header>
      {success ? <section className="success-panel" id="order-success" tabIndex={-1} role="status">
        <Icon name="check" size={42} /><h2>Заявка успешно подготовлена</h2>
        <p>Номер демонстрационной заявки: <strong>{success.requestNumber}</strong>.</p>
        <p>Это имитация отправки. Личные данные не передавались на сервер. Черновик очищен.</p>
        <div className="button-row"><Link className="button button--primary" to="/catalog">Вернуться в каталог</Link><button className="button button--secondary" onClick={clearDraft}>Новая заявка</button></div>
      </section> : loading ? <StatusPanel type="loading" /> : error
        ? <StatusPanel type="error" message={error} onRetry={reload} />
        : products.length === 0 ? <StatusPanel type="empty" title="Товары пока не добавлены" message="Для заявки нужен товар из каталога. Повторите загрузку позже." onRetry={reload} />
        : <div className="order-layout">
          <form className="order-panel" noValidate onSubmit={handleSubmit} aria-busy={sending}>
            <h2>Контактные данные</h2>
            <p className="muted small">Поля со звёздочкой обязательны. Для проверки можно использовать вымышленные данные.</p>
            {Object.values(errors).some(Boolean) && <p className="form-error-summary" role="alert">Проверьте выделенные поля. Заявка пока не отправлена.</p>}
            {submitError && <p className="form-error-summary" role="alert">{submitError}</p>}
            <fieldset disabled={sending} className="form-fields">
              <legend className="sr-only">Данные заявки</legend>
              <FormField id="order-name" label="Имя" error={errors.name} required><input {...fieldProps('name')} autoComplete="given-name" placeholder="Ваше имя" maxLength={80} required /></FormField>
              <FormField id="order-email" label="E-mail" error={errors.email} required><input {...fieldProps('email')} type="email" autoComplete="email" placeholder="name@example.com" maxLength={254} required /></FormField>
              <FormField id="order-phone" label="Телефон" error={errors.phone} required><input {...fieldProps('phone')} type="tel" autoComplete="tel" placeholder="+7 999 123-45-67" maxLength={30} required /></FormField>
              <FormField id="order-productId" label="Товар или тема заявки" error={errors.productId} required>
                <select {...fieldProps('productId')} required>
                  <option value="">Выберите товар</option>
                  {rows.length > 0 && <option value="cart">Вся корзина ({rows.reduce((sum, item) => sum + item.quantity, 0)} шт.)</option>}
                  {values.productId === 'cart' && rows.length === 0 && <option value="cart">Вся корзина — пока пуста</option>}
                  {products.map((product) => <option value={product.id} key={product.id}>{product.name}{product.status === 'out-of-stock' ? ' — уточнить наличие' : ''}</option>)}
                  {values.productId && values.productId !== 'cart' && !selectedProduct && <option value={values.productId}>Товар не найден</option>}
                </select>
              </FormField>
              <FormField id="order-comment" label="Комментарий" error={errors.comment} className="form-field--wide">
                <textarea {...fieldProps('comment')} rows={4} maxLength={1000} placeholder="Уточните пожелания или задайте вопрос" />
              </FormField>
              <div className="form-field--wide">
                <label className="checkbox-label consent-label" htmlFor="order-consent"><input id="order-consent" name="consent" type="checkbox" checked={values.consent} onChange={changeField} required aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? 'order-consent-error' : undefined} /><span>Согласен на обработку данных для демонстрационной заявки *</span></label>
                {errors.consent && <p className="field-error" id="order-consent-error">{errors.consent}</p>}
                <label className="checkbox-label draft-label"><input type="checkbox" checked={saveDraft} onChange={(event) => setSaveDraft(event.target.checked)} /><span>Сохранять черновик на этом устройстве</span></label>
                <p className="small muted">Черновик хранится только в этом браузере. Согласие не сохраняется. После успешной подготовки заявки черновик удаляется.</p>
                {draftWarning && <p role="status" className="small">{draftWarning}</p>}
              </div>
              <div className="button-row form-field--wide"><button className="button button--primary" type="submit">{sending ? 'Подготавливаем…' : 'Подготовить заявку'}<Icon name="arrow-right" size={18} /></button><button className="button button--quiet" type="button" onClick={clearDraft}>Очистить форму</button></div>
            </fieldset>
          </form>
          <aside className="order-summary">
            <p className="eyebrow">Ваша заявка</p><h2>{fromCart ? 'Коллекция из корзины' : selectedProduct?.name || 'Выберите фигурку'}</h2>
            {fromCart ? <ul>{rows.map(({ product, quantity }) => <li key={product.id}>{product.name}<span>{quantity} шт.</span></li>)}</ul> : <p>{selectedProduct?.shortDescription || 'Товар или вся корзина появятся здесь после выбора в форме.'}</p>}
            {(selectedProduct || (fromCart && rows.length > 0)) && <><p className="order-summary__price">{formatPrice(subtotal - discount)}</p>{discount > 0 && <p className="small">Включена скидка по промокоду: {formatPrice(discount)}</p>}</>}
            {(fromCart ? rows.some(({ product }) => hasOriginalCurrencyPrice(product)) : selectedProduct && hasOriginalCurrencyPrice(selectedProduct)) && <p className="rate-status">{pricingNote}</p>}
            <p className="inline-note">Учебная заявка, не покупка. Оплата и реальная доставка не предусмотрены.</p>
            <Link className="text-link" to="/catalog">Продолжить выбор <Icon name="arrow-right" size={18} /></Link>
          </aside>
        </div>}
    </div>
  );
}
