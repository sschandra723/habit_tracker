// localStorage and sessionStorage, for browsers where they can be blocked or full.
// If a write fails, the value is kept in memory until the page is closed.

function safe(area) {
    const memory = new Map();
    return {
        get(key) {
            if (memory.has(key)) return memory.get(key);
            try {
                return window[area].getItem(key);
            } catch {
                return null;
            }
        },
        set(key, value) {
            try {
                window[area].setItem(key, value);
                memory.delete(key);
            } catch {
                memory.set(key, value);
            }
        },
        remove(key) {
            memory.delete(key);
            try {
                window[area].removeItem(key);
            } catch {
                // blocked, so there's nothing stored to remove
            }
        },
        getJSON(key) {
            try {
                return JSON.parse(this.get(key));
            } catch {
                return null;
            }
        },
        setJSON(key, value) {
            this.set(key, JSON.stringify(value));
        },
    };
}

export const local = safe("localStorage");
export const session = safe("sessionStorage");
