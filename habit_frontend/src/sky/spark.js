import "./spark.css";

/**
 * Send a spark across the screen from a button to the star it lights.
 * Returns how long it takes in ms, so the star can wait for it.
 */
export function sendSpark(from, to) {
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const duration = Math.min(950, 420 + distance * 0.5);
    const bendX = from[0] + (to[0] - from[0]) * 0.45;
    const bendY = Math.min(from[1], to[1]) - Math.min(140, distance * 0.25);

    const spark = document.createElement("span");
    spark.className = "spark";
    spark.style.offsetPath = `path("M ${from.join(" ")} Q ${bendX} ${bendY} ${to.join(" ")}")`;
    document.body.append(spark);
    const flight = spark.animate(
        [
            { offsetDistance: "0%", opacity: 0, scale: "0.4 1" },
            { offsetDistance: "12%", opacity: 1, scale: "1 1" },
            { offsetDistance: "100%", opacity: 1, scale: "0.5 0.7" },
        ],
        { duration, easing: "cubic-bezier(0.5, 0, 0.6, 1)" },
    );
    flight.finished.catch(() => {}).finally(() => spark.remove());
    return duration;
}
