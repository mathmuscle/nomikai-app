// Runs on Cloudflare Pages (nomikai-moriage.pages.dev/keep). `wrangler pages deploy` picks it up from this folder.
import { handleKeep } from "../shared/keep";

export const onRequest = ({ request }: { request: Request }) => handleKeep(request);
