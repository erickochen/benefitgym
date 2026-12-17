// The outer middleware: it runs around EmDash and sees a page as it leaves, so it finishes the policy there.
import { defineMiddleware } from "astro:middleware";
import { hashVan, KOP, metBronnen, metHandlers, metScripts } from "./csp";
import { staticUrl } from "./static";

// The panel under this path sends the policy of EmDash, which stays as it is.
const PANEEL = "/_emdash";

export const onRequest = defineMiddleware(async (context, next) => {
	const antwoord = await next();
	const kop = antwoord.headers.get(KOP);
	const html = antwoord.headers.get("Content-Type")?.includes("text/html");
	if (!kop || !html || context.url.pathname.startsWith(PANEEL)) return antwoord;

	// The whole page, so every component has reported its inline script.
	const pagina = await antwoord.text();
	const headers = new Headers(antwoord.headers);
	// The host of the fonts plus the drawings may serve both, whatever its scheme.
	const host = new URL(staticUrl()).origin;
	const basis = metBronnen(kop, { "font-src": [host], "img-src": [host] });
	const metHost = context.locals.handlers ? metHandlers(basis) : basis;
	// The scripts of the EmDash toolbar are in the policy already: EmDash reports their hashes to Astro.
	const gemeld = await Promise.all([...(context.locals.scripts ?? [])].map(hashVan));
	headers.set(KOP, metScripts(metHost, gemeld));
	return new Response(pagina, { status: antwoord.status, statusText: antwoord.statusText, headers });
});
