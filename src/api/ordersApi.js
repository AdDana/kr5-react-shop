// Это имитация отправки: личные данные НЕ уходят на сервер и здесь не сохраняются.
// Позже тело этой функции можно заменить на fetch('/api/orders', { method: 'POST', ... }).
export async function submitOrder(values) {
  if (!values || typeof values.name !== 'string' || typeof values.email !== 'string') {
    throw new Error('Не удалось подготовить заявку: проверьте заполнение формы.');
  }

  await new Promise((resolve) => setTimeout(resolve, 500));

  return {
    requestNumber: `DEMO-${Date.now().toString(36).toUpperCase()}`,
    submittedAt: new Date().toISOString(),
    demo: true,
  };
}
