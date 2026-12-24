// Whether a request has been waiting so long that the server is probably waking up.
// Free hosting puts it to sleep when nobody is using it.

let waiting = 0;
const listeners = new Set();

const change = (by) => {
    waiting += by;
    listeners.forEach((listener) => listener());
};

export const serverStatus = {
    startWaiting: () => change(1),
    stopWaiting: () => change(-1),
    isSlow: () => waiting > 0,
    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};
