import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { HabitsProvider, useHabits } from "../state/habits";
import Brand from "./Brand";
import CrashGuard from "./CrashGuard";
import Icon from "./Icon";
import LoadFailed from "./LoadFailed";
import ServerNotice from "./ServerNotice";
import ThemeSwitch from "./ThemeSwitch";
import "./Shell.css";

const PLACES = [
    { to: "/dashboard", icon: "today", label: "Today" },
    { to: "/sky", icon: "sky", label: "Sky" },
    { to: "/analytics", icon: "insights", label: "Insights" },
];

/** Everything around the signed-in pages: the way in, the way around, and news about the server. */
export default function Shell() {
    const { mode, ended, hasAccount, signOut } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    if (mode === "out") {
        return ended === "left" ? <Navigate to="/" replace /> : <Navigate to="/auth" replace state={{ from: location.pathname }} />;
    }

    const leaveDemo = () => {
        signOut();
        navigate("/dashboard");
    };

    return (
        <HabitsProvider key={mode}>
            <a className="skip" href="#page">
                Skip to the page
            </a>
            <header className="nav">
                <Link to="/dashboard" className="nav__brand" aria-label="HabitTracker, today" viewTransition>
                    <Brand />
                </Link>
                <nav className="nav__places" aria-label="Main">
                    {PLACES.map(({ to, icon, label }) => (
                        <NavLink key={to} to={to} className="nav__place" viewTransition>
                            <Icon name={icon} />
                            {label}
                        </NavLink>
                    ))}
                    <NavLink to="/new" className="nav__place nav__place--new" viewTransition>
                        <Icon name="plus" />
                        New habit
                    </NavLink>
                </nav>
                <div className="nav__own">
                    <ThemeSwitch />
                    {mode === "demo" && hasAccount && (
                        <button type="button" className="button button--main nav__signup" onClick={leaveDemo}>
                            Back to your own
                        </button>
                    )}
                    {mode === "demo" && !hasAccount && (
                        <Link to="/auth?tab=signup" className="button button--main nav__signup">
                            Create your own
                        </Link>
                    )}
                    {mode === "account" && (
                        <NavLink to="/account" className="nav__account" viewTransition>
                            <Icon name="person" />
                            <span>Account</span>
                        </NavLink>
                    )}
                </div>
            </header>
            <ServerNotice>You can carry on; everything you mark is saved once it's ready.</ServerNotice>
            <CrashGuard key={location.pathname}>
                <Page />
            </CrashGuard>
        </HabitsProvider>
    );
}

function Page() {
    const { status } = useHabits();
    const { pathname } = useLocation();
    // Signing out has to work whatever state the server is in
    return status === "failed" && pathname !== "/account" ? <LoadFailed /> : <Outlet />;
}
