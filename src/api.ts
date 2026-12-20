// Where the room server (the Worker) lives. Empty means the same site as the page.
// The Cloudflare Pages build sets VITE_API_ORIGIN so the page on pages.dev talks to the Worker.
const origin = (import.meta.env.VITE_API_ORIGIN ?? "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${origin}${path}`;
}

export function wsUrl(path: string): string {
  const base = origin || location.origin;
  return base.replace(/^http/, "ws") + path;
}
