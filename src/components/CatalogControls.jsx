import { useId } from 'react';
import Icon from './Icon.jsx';

export default function CatalogControls({
  search, category, sort, onlyAvailable, categories,
  onSearchChange, onCategoryChange, onSortChange, onAvailabilityChange, onReset,
}) {
  const id = useId();

  return (
    <form className="catalog-controls" role="search" aria-label="Поиск и фильтрация товаров" onSubmit={(event) => event.preventDefault()}>
      <div className="catalog-controls__field catalog-controls__search">
        <label htmlFor={`${id}-search`}>Поиск по названию</label>
        <div className="search-input">
          <Icon name="search" size={19} />
          <input
            id={`${id}-search`}
            type="search"
            placeholder="Например, Нендороид"
            autoComplete="off"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
      </div>
      <div className="catalog-controls__field">
        <label htmlFor={`${id}-category`}>Категория</label>
        <select id={`${id}-category`} value={category} onChange={(event) => onCategoryChange(event.target.value)}>
          <option value="all">Все категории</option>
          {categories.map((item) => <option value={item} key={item}>{item}</option>)}
        </select>
      </div>
      <div className="catalog-controls__field">
        <label htmlFor={`${id}-sort`}>Сортировка</label>
        <select id={`${id}-sort`} value={sort} onChange={(event) => onSortChange(event.target.value)}>
          <option value="default">По умолчанию</option>
          <option value="price-asc">Сначала дешевле</option>
          <option value="price-desc">Сначала дороже</option>
          <option value="name-asc">Название: А — Я</option>
          <option value="name-desc">Название: Я — А</option>
        </select>
      </div>
      <div className="catalog-controls__bottom">
        <label className="checkbox-label">
          <input type="checkbox" checked={onlyAvailable} onChange={(event) => onAvailabilityChange(event.target.checked)} />
          <span>Только в наличии</span>
        </label>
        <button className="button button--quiet" type="button" onClick={onReset}>Сбросить фильтры</button>
      </div>
    </form>
  );
}
