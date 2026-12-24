// Points on the sky are unit vectors. The camera is a quaternion that turns its own axes
// (right, up, forward) into the sky's, so turning from one constellation to another takes the
// shortest path and stays smooth near the poles.

export const RAD = Math.PI / 180;

/** Right ascension and declination in degrees to a unit vector. */
export function toVector(ra, dec) {
    const a = ra * RAD;
    const d = dec * RAD;
    return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The camera's axes when it faces a point with north up. Seen from inside the sky, east is on the left. */
function axesFacing(ra, dec) {
    const a = ra * RAD;
    const d = dec * RAD;
    return [
        [Math.sin(a), -Math.cos(a), 0],
        [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)],
        toVector(ra, dec),
    ];
}

/** Camera orientation that faces a point with north up. */
export function facing(ra, dec) {
    const [r, u, f] = axesFacing(ra, dec);
    // Rotation matrix with the axes as columns, turned into a quaternion [x, y, z, w]
    const m00 = r[0], m10 = r[1], m20 = r[2];
    const m01 = u[0], m11 = u[1], m21 = u[2];
    // right x up points backwards, because the sky is seen from inside, so flip forward to keep a proper rotation
    const m02 = -f[0], m12 = -f[1], m22 = -f[2];
    const trace = m00 + m11 + m22;
    let q;
    if (trace > 0) {
        const s = Math.sqrt(trace + 1) * 2;
        q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
    } else if (m00 > m11 && m00 > m22) {
        const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
        q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
    } else if (m11 > m22) {
        const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
        q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
    } else {
        const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
        q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
    }
    return q;
}

/** The camera's right, up and forward axes for an orientation. */
export function axes([x, y, z, w]) {
    return [
        [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
        [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
        [-2 * (x * z + y * w), -2 * (y * z - x * w), -(1 - 2 * (x * x + y * y))],
    ];
}

/** Turn part of the way from one orientation to another. */
export function between(a, b, t) {
    let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let to = b;
    if (cos < 0) {
        cos = -cos;
        to = b.map((v) => -v);
    }
    let from = 1 - t;
    let toward = t;
    if (cos < 0.9995) {
        const angle = Math.acos(cos);
        from = Math.sin((1 - t) * angle) / Math.sin(angle);
        toward = Math.sin(t * angle) / Math.sin(angle);
    }
    const q = a.map((v, i) => v * from + to[i] * toward);
    const length = Math.hypot(...q);
    return q.map((v) => v / length);
}

/** Angle in degrees between the directions two orientations face. */
export function turnBetween(a, b) {
    return Math.acos(Math.min(1, Math.max(-1, dot(axes(a)[2], axes(b)[2])))) / RAD;
}

/** Where an orientation faces, as right ascension and declination in degrees. */
export function facingPoint(q) {
    const f = axes(q)[2];
    return { ra: (Math.atan2(f[1], f[0]) / RAD + 360) % 360, dec: Math.asin(Math.min(1, Math.max(-1, f[2]))) / RAD };
}

/** Stereographic projection of one point onto a plane touching the sky at (ra, dec). Used for the small figures. */
export function flatten(ra, dec, ra0, dec0) {
    const [r, u, f] = axesFacing(ra0, dec0);
    const v = toVector(ra, dec);
    const k = 2 / (1 + dot(v, f));
    return [dot(v, r) * k, -dot(v, u) * k];
}

/**
 * Right ascension that is due south (or north, from the southern hemisphere) at a moment.
 * Longitude is estimated from the clock's offset, which is exact in India and within a
 * constellation's width in most places.
 */
export function overheadRA(moment = new Date()) {
    const days = moment.getTime() / 86_400_000 + 2440587.5 - 2451545;
    const longitude = -moment.getTimezoneOffset() / 4;
    return (((280.46062 + 360.98564737 * days + longitude) % 360) + 360) % 360;
}
