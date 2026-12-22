import { Link } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle.js';

export default function AboutPage() {
  usePageTitle('О проекте');
  return (
    <div className="container page-section">
      <header className="page-heading"><h1>О магазине</h1><p>Учебный магазин коллекционных фигурок. Версия на React сохраняет оформление предыдущих контрольных работ.</p></header>
      <div className="about-grid">
        <section><span className="about-number">01</span><h2>Одна страница, много маршрутов</h2><p>React Router переключает главную, каталог, страницу товара, корзину, избранное и форму без полной перезагрузки документа.</p></section>
        <section><span className="about-number">02</span><h2>Компоненты вместо копий</h2><p>Шапка, карточка, изображение, список товаров и поле формы используются повторно. Данные передаются через props.</p></section>
        <section><span className="about-number">03</span><h2>Данные отдельно от интерфейса</h2><p>Товары загружаются из локального JSON через API-слой. Предусмотрены состояния загрузки, ошибки и повторная попытка.</p></section>
        <section><span className="about-number">04</span><h2>Состояние сохраняется</h2><p>Корзина и избранное хранятся в localStorage. Черновик заявки сохраняется только с вашего разрешения.</p></section>
      </div>
      <section className="privacy-note"><h2>Важно о демонстрации</h2><p>Названия серий, цены и характеристики приведены для учебного примера. Представленные иллюстрации взяты из материалов предыдущей работы. Этот сайт не принимает платежи, не отправляет личные данные и не оформляет реальные покупки.</p><p>Автор: Аннинкова Дана Дмитриевна, ЭФБО-06-25.</p><Link className="button button--primary" to="/catalog">Посмотреть каталог</Link></section>
    </div>
  );
}
