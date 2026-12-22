// Разметка подписи и ошибки общая, а input/select/textarea передаётся через children.
export default function FormField({ id, label, error, hint, required = false, className = '', children }) {
  return (
    <div className={`form-field${error ? ' has-error' : ''}${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className="required-mark" aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && <p className="form-field__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="form-field__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}
