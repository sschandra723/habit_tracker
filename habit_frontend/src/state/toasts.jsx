import { createContext, use, useCallback, useMemo, useRef, useState } from "react";
import "./toasts.css";

const ToastContext = createContext(() => {});

/** Longer messages, and ones with something to press, stay up longer. */
const lifetime = ({ message, action }) => 3_500 + message.length * 45 + (action ? 3_000 : 0);

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(1);

    const dismiss = useCallback((id) => setToasts((shown) => shown.filter((toast) => toast.id !== id)), []);

    /** @param toast { message, tone?: "error", action?: { label, run } } */
    const show = useCallback(
        (toast) => {
            const id = nextId.current++;
            // The same message twice in a row replaces the first, so repeated failures don't pile up
            setToasts((shown) => [...shown.filter((other) => other.message !== toast.message).slice(-2), { ...toast, id }]);
            setTimeout(() => dismiss(id), lifetime(toast));
        },
        [dismiss],
    );

    const value = useMemo(() => show, [show]);
    return (
        <ToastContext value={value}>
            {children}
            <div className="toasts" role="status" aria-live="polite">
                {toasts.map(({ id, message, tone, action }) => (
                    <div key={id} className={`toast ${tone === "error" ? "toast--error" : ""}`}>
                        <p>{message}</p>
                        {action && (
                            <button
                                type="button"
                                className="toast__action"
                                onClick={() => {
                                    dismiss(id);
                                    action.run();
                                }}
                            >
                                {action.label}
                            </button>
                        )}
                        <button type="button" className="toast__close" aria-label="Dismiss" onClick={() => dismiss(id)}>
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                                <path d="M4 4l8 8M12 4l-8 8" />
                            </svg>
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext>
    );
}

export const useToast = () => use(ToastContext);
