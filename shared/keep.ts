// /keep remembers this phone's backup code in a cookie that only the server can set.
// Safari deletes everything a page stores by itself (localStorage) after 7 days without a visit, but not such a cookie.
// It has to come from the page's own site, so both the Pages function (functions/keep.ts) and the Worker answer it.
import { readSaveCode } from "./saved";

const COOKIE = "saveCode";
/** The longest browsers allow. Every visit starts it again. */
const MAX_AGE = 400 * 24 * 60 * 60;

function answer(request: Request, code: string | null, status = 200): Response {
  const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store" };
  if (code) {
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    headers["set-cookie"] = `${COOKIE}=${code}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax${secure}`;
  }
  return new Response(JSON.stringify({ code }), { status, headers });
}

export async function handleKeep(request: Request): Promise<Response> {
  if (request.method === "GET") {
    const found = (request.headers.get("cookie") ?? "").match(/(?:^|;\s*)saveCode=([^;]*)/);
    return answer(request, found ? readSaveCode(found[1]) : null);
  }
  // Asking for JSON keeps other sites from planting a code of theirs with a plain form.
  if (request.method === "POST" && request.headers.get("content-type")?.startsWith("application/json")) {
    const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
    const code = typeof body?.code === "string" ? readSaveCode(body.code) : null;
    return answer(request, code, code ? 200 : 400);
  }
  return answer(request, null, 405);
}
