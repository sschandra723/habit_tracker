import "./MarkButton.css";

/** An open ring that fills like a star on a chart. */
export default function MarkButton({ kept, label, onToggle, large = false }) {
    return (
        <button type="button" className={`mark ${large ? "mark--large" : ""}`} aria-pressed={kept} aria-label={label} onClick={onToggle}>
            <span className="mark__star" />
        </button>
    );
}
