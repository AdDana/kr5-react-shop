import Icon from './Icon.jsx';

export default function StatusPanel({ type = 'loading', title, message, onRetry }) {
  const loading = type === 'loading';
  const error = type === 'error';
  const defaultTitle = loading ? 'Загружаем фигурки…' : error ? 'Не получилось загрузить данные' : 'Здесь пока пусто';

  return (
    <section
      className={`status-panel status-panel--${type}`}
      role={error ? 'alert' : 'status'}
      aria-busy={loading}
    >
      {loading ? <span className="loading-spinner" aria-hidden="true" /> : <span className="status-panel__icon"><Icon name={error ? 'info' : 'search'} size={28} /></span>}
      <h2>{title || defaultTitle}</h2>
      {message && <p>{message}</p>}
      {onRetry && <button type="button" className="button button--primary" onClick={onRetry}>Повторить загрузку</button>}
    </section>
  );
}
