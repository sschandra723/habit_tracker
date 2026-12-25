export default function ShowPassword({ showing, onChange, label = "Show password" }) {
    return (
        <label className="choice choice--soft">
            <input type="checkbox" checked={showing} onChange={(event) => onChange(event.target.checked)} />
            {label}
        </label>
    );
}
