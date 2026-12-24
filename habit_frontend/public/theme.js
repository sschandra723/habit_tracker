// Applies the saved theme before the first paint. src/state/theme.jsx takes over from here.
(function () {
    var choice = "night";
    try {
        choice = localStorage.getItem("theme") || choice;
    } catch {
        // storage is blocked, so use the default
    }
    var hour = new Date().getHours();
    if (choice === "auto") choice = hour >= 7 && hour < 18 ? "day" : "night";
    document.documentElement.dataset.theme = choice;
})();
