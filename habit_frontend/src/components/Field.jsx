/** A labelled input with its message. Everything else goes to the input itself. */
export default function Field({ id, label, hint, error, ...input }) {
    return (
        <div className="field">
            <label className="field__label" htmlFor={id}>
                {label}
                {hint && <span className="field__beside">{hint}</span>}
            </label>
            <input id={id} name={id} className="input" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...input} />
            {error && (
                <p id={`${id}-error`} className="field__error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
