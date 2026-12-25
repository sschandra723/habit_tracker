// Plays the two services on the internet that the server talks to, so that the tests can read what
// it sends: the notification service of a browser, and the script that sends email.

import { createDecipheriv, createECDH, createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";

/** The name the server knows this computer by. Not set if it was started without .github/stand-ins.yml. */
export const HERE = process.env.STAND_INS;
const PORT = 9100;

export function startStandIns() {
    const received = []; // [address, body], oldest first
    const waiting = []; // [address, resolve]
    /** Hands over what somebody waits for. Messages for others, like the phone of an earlier test, stay where they are. */
    const handOver = () => {
        for (const waiter of [...waiting]) {
            const message = received.find(([address]) => address === waiter[0]);
            if (!message) continue;
            received.splice(received.indexOf(message), 1);
            waiting.splice(waiting.indexOf(waiter), 1);
            waiter[1](message[1]);
        }
    };
    const server = createServer(async (request, response) => {
        const parts = [];
        for await (const part of request) parts.push(part);
        received.push([request.url, Buffer.concat(parts)]);
        if (request.url === "/mail") response.end("sent");
        else response.writeHead(201).end();
        handOver();
    });
    server.listen(PORT, "0.0.0.0");
    return {
        /** The next thing to arrive at this address, however long that takes. */
        next: (address) =>
            new Promise((resolve) => {
                waiting.push([address, resolve]);
                handOver();
            }),
        stop: () => server.close(),
    };
}

const hmac = (key, ...parts) => parts.reduce((mac, part) => mac.update(part), createHmac("sha256", key)).digest();

/** A browser's side of the encryption (RFC 8291). Only whoever made these keys can read a message. */
export function createPhone() {
    const keys = createECDH("prime256v1");
    keys.generateKeys();
    const secret = randomBytes(16);
    const address = `/push/${randomBytes(8).toString("hex")}`;
    return {
        address,
        subscription: {
            endpoint: `http://${HERE}:${PORT}${address}`,
            keys: { p256dh: keys.getPublicKey().toString("base64url"), auth: secret.toString("base64url") },
        },
        read(body) {
            const salt = body.subarray(0, 16);
            const serverKey = body.subarray(21, 21 + body[20]);
            const locked = body.subarray(21 + body[20]);
            const input = hmac(hmac(secret, keys.computeSecret(serverKey)), "WebPush: info\0", keys.getPublicKey(), serverKey, Buffer.from([1]));
            const base = hmac(salt, input);
            const cipher = createDecipheriv("aes-128-gcm", hmac(base, "Content-Encoding: aes128gcm\0\x01").subarray(0, 16), hmac(base, "Content-Encoding: nonce\0\x01").subarray(0, 12));
            cipher.setAuthTag(locked.subarray(-16));
            const text = Buffer.concat([cipher.update(locked.subarray(0, -16)), cipher.final()]);
            return text.subarray(0, text.lastIndexOf(2)).toString();
        },
    };
}

/** For a page: hands out this phone's address instead of asking Google for one. */
export function useAddress(subscription) {
    if (!window.PushManager) return;
    const KEY = "standInSubscription";
    const made = () => ({ endpoint: subscription.endpoint, toJSON: () => subscription, unsubscribe: async () => sessionStorage.removeItem(KEY) });
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem(KEY) ? made() : null);
    PushManager.prototype.subscribe = async () => {
        sessionStorage.setItem(KEY, "yes");
        return made();
    };
}
