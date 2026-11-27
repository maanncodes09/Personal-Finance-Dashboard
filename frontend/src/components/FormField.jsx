import { useId } from 'react';

// `as` can be 'input' (default), 'select' or 'textarea'.
export default function FormField({ label, error, as: Tag = 'input', children, ...props }) {
  const id = useId();
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <Tag id={id} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined} {...props}>{children}</Tag>
      {error && <span id={`${id}-err`} className="field-error" role="alert">{error}</span>}
    </div>
  );
}
