import "./MarkButton.css";

/**
 * An open ring that fills like a star on a chart.
 * @param share  for habits that are counted: how much of the day is done, 0 to 1
 * @param count  and the number to show inside
 */
export default function MarkButton({ kept, label, onToggle, large = false, share = null, count = 0 }) {
    const counted = share !== null;
    return (
        <button type="button" className={`mark ${large ? "mark--large" : ""} ${counted ? "mark--counted" : ""}`} aria-pressed={kept} aria-label={label} onClick={onToggle}>
            <span className="mark__star" style={counted ? { "--share": Math.min(1, share) } : undefined}>
                {counted && !kept && count > 0 && count < 100 && count}
            </span>
        </button>
    );
}
