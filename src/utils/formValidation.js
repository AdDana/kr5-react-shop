export const initialForm = {
  name: '',
  email: '',
  phone: '',
  productId: '',
  comment: '',
  consent: false,
};

export function validateOrder(values, products = []) {
  const errors = {};
  const name = typeof values?.name === 'string' ? values.name.trim() : '';
  const email = typeof values?.email === 'string' ? values.email.trim() : '';
  const phone = typeof values?.phone === 'string' ? values.phone.trim() : '';
  const comment = typeof values?.comment === 'string' ? values.comment : '';
  const productId = String(values?.productId ?? '');

  // Поддерживаются русские и латинские буквы, пробел, дефис и апостроф.
  const namePattern = /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;
  if (name.length < 2 || name.length > 80 || !namePattern.test(name)) {
    errors.name = 'Введите имя от 2 до 80 символов: буквы, пробел, дефис или апостроф.';
  }

  // Это проверка формата адреса, а не существования почтового ящика.
  const emailPattern = /^[^\s@<>]+@[^\s@.<>]+(?:\.[^\s@.<>]+)+$/;
  const localPart = email.split('@')[0];
  const correctDots = !localPart.startsWith('.') && !localPart.endsWith('.') && !email.includes('..');
  if (email.length > 254 || !emailPattern.test(email) || !correctDots) {
    errors.email = 'Введите корректный e-mail, например name@example.com.';
  }

  const digits = phone.replace(/\D/g, '');
  const allowedCharacters = /^\+?\d[\d ()-]*\d$/.test(phone);
  const correctBrackets = !/[()]/.test(phone.replace(/\(\d{1,5}\)/g, ''));
  const russianNumber = /^8\d{10}$/.test(digits) && !phone.startsWith('+');
  const internationalNumber = phone.startsWith('+') && /^[1-9]\d{9,14}$/.test(digits) &&
    (!digits.startsWith('7') || digits.length === 11);

  if (!allowedCharacters || !correctBrackets || (!russianNumber && !internationalNumber)) {
    errors.phone = 'Введите телефон: +7 999 123-45-67, 8 999 123-45-67 или международный номер с +.';
  }

  // Для варианта «Вся корзина» страницу просят отдельно проверить, что корзина не пуста.
  const productExists = Array.isArray(products) && products.some((product) => String(product.id) === productId);
  if (productId !== 'cart' && !productExists) {
    errors.productId = 'Выберите товар или заявку по всей корзине.';
  }

  if (comment.length > 1000) {
    errors.comment = 'Комментарий должен содержать не более 1000 символов.';
  }

  if (values?.consent !== true) {
    errors.consent = 'Подтвердите согласие на обработку данных.';
  }

  return errors;
}
