import { useId, useLayoutEffect, useRef } from "react";
import "./Dialog.css";

/** A question that has to be answered first. The browser's own dialog handles focus and the Escape key. */
export default function Dialog({ title, children, confirm, cancel = "Cancel", danger = false, busy = false, error, onConfirm, onCancel }) {
    const dialog = useRef(null);
    const id = useId();

    // A layout effect, so it's closed while still on the page: that's when the browser puts the focus back
    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal?.();
        return () => element.close?.();
    }, []);

    return (
        <dialog
            ref={dialog}
            className="dialog"
            aria-labelledby={id}
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onCancel();
            }}
        >
            <h2 id={id}>{title}</h2>
            <div className="dialog__body">{children}</div>
            {error && (
                <p className="field__error" role="alert">
                    {error}
                </p>
            )}
            <div className="dialog__actions">
                <button type="button" className="button" disabled={busy} onClick={onCancel}>
                    {cancel}
                </button>
                <button type="button" className={`button ${danger ? "button--danger" : "button--main"}`} disabled={busy} onClick={onConfirm}>
                    {confirm}
                </button>
            </div>
        </dialog>
    );
}
