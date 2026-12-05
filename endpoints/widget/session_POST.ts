import superjson from "superjson";

// Lingua Quest chat is private to authenticated app accounts. Public widget
// sessions are intentionally disabled to prevent anonymous, unmetered AI usage.
export const flootPreflight = true;

export async function handle(_request: Request): Promise<Response> {
  return new Response(superjson.stringify({ error: "Public widget chat is not enabled." }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
