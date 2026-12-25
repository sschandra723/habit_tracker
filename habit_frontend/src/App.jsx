import { Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import FollowNotifications from "./components/FollowNotifications";
import Shell from "./components/Shell";
import { lazyPage } from "./lazyPage";
import { Arrival } from "./lib/arrival";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import LandingPage from "./pages/LandingPage";
import NotFound from "./pages/NotFound";
import StartDemo from "./pages/StartDemo";
import { AuthProvider, useAuth } from "./state/auth";
import { SkyProvider } from "./state/sky";
import { ThemeProvider } from "./state/theme";
import { ToastProvider } from "./state/toasts";

const Account = lazyPage(() => import("./pages/Account"));
const Analytics = lazyPage(() => import("./pages/Analytics"));
const Atlas = lazyPage(() => import("./pages/Atlas"));
const ForgotPassword = lazyPage(() => import("./pages/ForgotPassword"));
const HabitPage = lazyPage(() => import("./pages/HabitPage"));
const NewHabit = lazyPage(() => import("./pages/NewHabit"));
const ResetPassword = lazyPage(() => import("./pages/ResetPassword"));
const SelectHabits = lazyPage(() => import("./pages/SelectHabits"));

/** Anyone who's signed in goes straight to their habits. */
function Home() {
    const { mode } = useAuth();
    return mode === "account" ? <Navigate to="/dashboard" replace /> : <LandingPage />;
}

export default function App() {
    return (
        <ThemeProvider>
            <ToastProvider>
                <AuthProvider>
                    <BrowserRouter>
                        <SkyProvider>
                            <Suspense fallback={null}>
                                <Routes>
                                    <Route path="/" element={<Home />} />
                                    <Route path="/auth" element={<Auth />} />
                                    <Route path="/forgot" element={<ForgotPassword />} />
                                    <Route path="/reset" element={<ResetPassword />} />
                                    <Route path="/demo" element={<StartDemo />} />

                                    <Route element={<Shell />}>
                                        <Route path="/dashboard" element={<Dashboard />} />
                                        <Route path="/habit/:id" element={<HabitPage />} />
                                        <Route path="/new" element={<NewHabit />} />
                                        <Route path="/select-habits" element={<SelectHabits />} />
                                        <Route path="/sky" element={<Atlas />} />
                                        <Route path="/analytics" element={<Analytics />} />
                                        <Route path="/account" element={<Account />} />
                                    </Route>

                                    <Route path="*" element={<NotFound />} />
                                </Routes>
                                <Arrival />
                                <FollowNotifications />
                            </Suspense>
                        </SkyProvider>
                    </BrowserRouter>
                </AuthProvider>
            </ToastProvider>
        </ThemeProvider>
    );
}
