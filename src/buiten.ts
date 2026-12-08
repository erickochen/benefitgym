// The outer middleware: it runs around EmDash and sees a page as it leaves, so it finishes the policy there.
import { defineMiddleware } from "astro:middleware";
import { hashVan, KOP, metBronnen, metHandlers, metInline, metScripts } from "./csp";
import { staticUrl } from "./static";

// The panel under this path sends the policy of EmDash, which stays as it is.
const PANEEL = "/_emdash";
// The script of the Edit button, which EmDash adds to every public page after the render. It is the same for every
// visitor and changes with a version of EmDash.
const KNOP_BEWERKEN = "'sha256-rUIyeMs9E+s/obfhmMjItEAEyxBwvd0yysLdlz1n6/c='";
// How EmDash marks the page of a signed-in editor: never cached, with its toolbar in the page.
const NIET_GEDEELD = "private, no-store";
const WERKBALK = 'id="emdash-toolbar"';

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
	// The toolbar of an editor carries a token of its own in an inline script, which no hash covers.
	const redacteur = headers.get("Cache-Control") === NIET_GEDEELD && pagina.includes(WERKBALK);
	const gemeld = await Promise.all([...(context.locals.scripts ?? [])].map(hashVan));
	headers.set(KOP, redacteur ? metInline(metHost) : metScripts(metHost, [...gemeld, KNOP_BEWERKEN]));
	return new Response(pagina, { status: antwoord.status, statusText: antwoord.statusText, headers });
});
