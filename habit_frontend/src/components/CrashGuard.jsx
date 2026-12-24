import { Component } from "react";

/** If a page breaks, say so and offer a way on, instead of leaving an empty screen. */
export default class CrashGuard extends Component {
    state = { broken: false };

    static getDerivedStateFromError() {
        return { broken: true };
    }

    render() {
        if (!this.state.broken) return this.props.children;
        return (
            <main id="page" className="crash">
                <h1>This page stopped working</h1>
                <p className="page-note">Your days are safe. Reloading usually sorts it out.</p>
                <button type="button" className="button button--main" onClick={() => window.location.reload()}>
                    Reload the page
                </button>
            </main>
        );
    }
}
