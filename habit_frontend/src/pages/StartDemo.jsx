import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";

/** /demo is a link people can share. It opens the app with made-up habits. */
export default function StartDemo() {
    const { mode, startDemo } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (mode !== "demo") startDemo();
        else navigate("/dashboard", { replace: true });
    }, [mode, startDemo, navigate]);

    return null;
}
