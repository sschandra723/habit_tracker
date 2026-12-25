import { useSyncExternalStore } from "react";
import { serverStatus } from "../lib/serverStatus";
import "./ServerNotice.css";

/** Free hosting sleeps when nobody uses it. Say so, rather than leaving people wondering. */
export default function ServerNotice({ children }) {
    const slow = useSyncExternalStore(serverStatus.subscribe, serverStatus.isSlow);
    return (
        <div className="server-notice" role="status">
            {slow && <p>The server is waking up, which can take a minute or two. {children}</p>}
        </div>
    );
}
