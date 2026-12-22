export default function ProductImage({ product, large = false, eager = false }) {
  // BASE_URL учитывает папку проекта при публикации, например /kr5-react-shop/.
  const imageBase = `${import.meta.env.BASE_URL}${product.imageBase}`;
  // sizes соответствует сетке 1/2/3: боковая панель каталога может сделать фото меньше.
  // Общая верхняя оценка подходит также главной странице и избранному.
  const sizes = large
    ? '(min-width: 1192px) 566px, (min-width: 768px) calc((100vw - 60px) / 2), (min-width: 632px) 598px, calc(100vw - 34px)'
    : '(min-width: 1192px) 348px, (min-width: 1050px) calc((100vw - 151px) / 3), (min-width: 640px) calc((100vw - 106px) / 2), calc(100vw - 60px)';

  return (
    <picture className={`product-media product-image${large ? ' product-image--large' : ''}`}>
      <source
        type="image/webp"
        srcSet={`${imageBase}-320.webp 320w, ${imageBase}-640.webp 640w, ${imageBase}-960.webp 960w`}
        sizes={sizes}
      />
      <img
        src={`${imageBase}.jpg`}
        alt={`Коллекционная фигурка «${product.name}»`}
        width="960"
        height="1152"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    </picture>
  );
}
