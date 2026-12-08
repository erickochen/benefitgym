import { EmDashWorker, PluginBridge } from "@emdash-cms/cloudflare/worker";
import { alsMarkdown, isPagina, metVary, wiltMarkdown } from "./markdown";

export { PluginBridge };

// From this status on a response is a failed render, which the edge cache must not keep for the lifetime of its route.
const SERVERFOUT = 500;
// The media route of the panel serves the favicon, the logo plus the photos. EmDash keeps an image at the edge and purges
// it there when replaced, but tells a browser to ask again every time, so a browser keeps a file an hour.
const MEDIA_PAD = "/_emdash/api/media/file/";
// The image endpoint serves resized versions of the same files, so a browser keeps those an hour too.
const BEELD_PAD = "/_image";
const MEDIA_BROWSER_SECONDEN = 3_600;
const OK = 200;
const NIET_GEWIJZIGD = 304;
// EmDash lists the render time plus the database and cache counters of every request in this header.
const TIMING = "Server-Timing";

/** The response without the timings of its render, which stay inside the worker. */
function zonderTiming(antwoord: Response): Response {
	if (!antwoord.headers.has(TIMING)) return antwoord;
	const headers = new Headers(antwoord.headers);
	headers.delete(TIMING);
	return new Response(antwoord.body, { status: antwoord.status, statusText: antwoord.statusText, headers });
}

/** The response without the headers that would store it in the Workers Cache. */
function zonderCache(antwoord: Response): Response {
	const headers = new Headers(antwoord.headers);
	headers.set("Cloudflare-CDN-Cache-Control", "no-store");
	headers.delete("Cache-Tag");
	return new Response(antwoord.body, { status: antwoord.status, statusText: antwoord.statusText, headers });
}

/** A path of the media route on this site, or a resized version of one through the image endpoint. */
function isMediaPad(url: URL): boolean {
	if (url.pathname.startsWith(MEDIA_PAD)) return true;
	const bron = url.pathname === BEELD_PAD ? url.searchParams.get("href") : null;
	if (!bron) return false;
	try {
		const href = new URL(bron, url);
		return href.origin === url.origin && href.pathname.startsWith(MEDIA_PAD);
	} catch {
		return false;
	}
}

/** A media file of the panel, as a GET or HEAD that found it, without a cookie that a shared cache must not keep. */
function isMedia(request: Request, antwoord: Response): boolean {
	return (
		["GET", "HEAD"].includes(request.method) &&
		isMediaPad(new URL(request.url)) &&
		[OK, NIET_GEWIJZIGD].includes(antwoord.status) &&
		!antwoord.headers.has("Set-Cookie")
	);
}

/** The media file with the browser lifetime above; its validators stay, so a browser can still ask whether it changed. */
function metMediaCache(antwoord: Response): Response {
	const headers = new Headers(antwoord.headers);
	headers.set("Cache-Control", `public, max-age=${MEDIA_BROWSER_SECONDEN}`);
	return new Response(antwoord.body, { status: antwoord.status, statusText: antwoord.statusText, headers });
}

// The entrypoint of EmDash stays the default, so a scheduled publish also purges the Workers Cache.
export default class extends EmDashWorker {
	// A page goes out as markdown when the request asks for it, and always with a Vary on Accept.
	async fetch(request: Request): Promise<Response> {
		const antwoord = zonderTiming(await super.fetch(request));
		if (antwoord.status >= SERVERFOUT) return zonderCache(antwoord);
		if (isMedia(request, antwoord)) return metMediaCache(antwoord);
		if (!isPagina(request, antwoord)) return antwoord;
		return wiltMarkdown(request.headers.get("Accept")) ? alsMarkdown(antwoord, request.url) : metVary(antwoord);
	}
}
