import { Link } from "react-router-dom";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";

const SOUTH = { ra: 60, dec: -70, fov: 90 }; // a stretch of sky with hardly any of our constellations in it

export default function NotFound() {
    useTitle("Page not found");
    return (
        <div className="split">
            <SkyWindow className="split__sky" look={SOUTH} lit={{}} />
            <main id="page" className="split__page">
                <h1>There's nothing at this address</h1>
                <p className="page-note">The link may be old, or have a typo in it.</p>
                <Link to="/" className="button button--main">
                    Go to the start
                </Link>
            </main>
        </div>
    );
}
