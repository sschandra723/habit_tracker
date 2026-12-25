// Vercel runs this once a day (see "crons" in vercel.json). Supabase pauses a free database that goes
// unused for a week, and without its database the server can't start. Asking the server how it is
// makes it use the database.

const GIVE_UP_AFTER_MS = 50_000; // the server carries on starting even if nobody waits for its answer

export async function GET() {
    try {
        const response = await fetch(`${process.env.REACT_APP_API_URL}/api/health`, { signal: AbortSignal.timeout(GIVE_UP_AFTER_MS) });
        return Response.json({ server: response.ok ? "healthy" : `answered with ${response.status}` });
    } catch {
        return Response.json({ server: "still starting" });
    }
}
