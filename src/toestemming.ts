// The rules of the cookie banner plus Google Consent Mode v2: when Tag Manager runs, the stored choice of a visitor
// and the script that sets consent plus loads Tag Manager once a category is on. The content scripts load this file in
// Node without a bundler, so it imports nothing at runtime.
import type { PtBlok } from "./praktisch";

/** A container ID as Tag Manager hands it out, such as GTM-AB12CDE3. */
const TAG_MANAGER = /^GTM-[A-Z0-9]+$/;
/** The pattern of the field in Gegevens; an empty field turns Tag Manager plus the banner off. */
export const TAG_MANAGER_VELD = "^(GTM-[A-Z0-9]+)?$";
export const GTM_SRC = "https://www.googletagmanager.com/gtm.js";
/** The address of the container script for one ID. */
export const gtmSrc = (id: string) => `${GTM_SRC}?id=${encodeURIComponent(id)}`;

/** The ID as Ivan may type it: without spaces around it plus in capitals. */
export const normaliseerTagManager = (waarde: unknown) =>
	typeof waarde === "string" ? waarde.trim().toUpperCase() : "";

/** The container ID of a field, or null when it is empty or not an ID. */
export function tagManagerId(waarde: unknown): string | null {
	const id = typeof waarde === "string" ? waarde.trim() : "";
	return TAG_MANAGER.test(id) ? id : null;
}

/** The two categories a visitor chooses, each with the signals of Consent Mode v2 it grants. */
export const SIGNALEN = {
	statistieken: ["analytics_storage"],
	marketing: ["ad_storage", "ad_user_data", "ad_personalization"],
} as const;
export type Categorie = keyof typeof SIGNALEN;
export const CATEGORIEEN = Object.keys(SIGNALEN) as Categorie[];

/** Every signal, granted for the categories in the list and denied for the rest. */
export function signalenVan(aan: readonly string[]): Record<string, "granted" | "denied"> {
	return Object.fromEntries(
		CATEGORIEEN.flatMap((c) => SIGNALEN[c].map((s) => [s, aan.includes(c) ? "granted" : "denied"])),
	);
}

/** The event after a choice, so a tag that waited for consent can fire on the page where it was given. */
export const KEUZE_EVENT = "consent_update";

/** The first-party cookies Google sets for each category, which a choice without that category expires. */
export const COOKIENAMEN: Record<Categorie, RegExp> = {
	statistieken: /^(_ga|_gid|_gat)(_|$)/,
	marketing: /^(_gcl|_gac)_/,
};

/** The cookies a choice expires: those of every category it leaves off, whatever was stored before. */
export function teVerlopen(namen: readonly string[], aan: readonly string[]): string[] {
	const uit = CATEGORIEEN.filter((c) => !aan.includes(c));
	return namen.filter((naam) => uit.some((c) => COOKIENAMEN[c].test(naam)));
}

// A moment long past, so the browser drops the cookie at once.
const VERLOPEN = "expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0";

/** The cookie lines that expire one cookie on path /: without a domain plus on every domain from the host up to its
 * last two labels, where Google puts its cookies. A host without dots or an IP address takes the first alone. */
export function verloopRegels(naam: string, host: string): string[] {
	const delen = host.split(".");
	const ip = /^\d+$/.test(delen.at(-1) ?? "");
	const domeinen = delen.length < 2 || ip ? [] : delen.slice(0, -1).map((_, i) => delen.slice(i).join("."));
	return [`${naam}=; path=/; ${VERLOPEN}`, ...domeinen.map((d) => `${naam}=; path=/; domain=${d}; ${VERLOPEN}`)];
}

/** Where the browser keeps the choice, first-party, plus its version. */
export const OPSLAG = "benefitgym-toestemming";
// Raise the version when the categories change, so every visitor is asked again.
export const VERSIE = 1;
// After a year the banner asks again.
export const GELDIG_MS = 365 * 24 * 60 * 60 * 1000;

/** The stored form of a choice: the version, the moment plus the categories that are on. */
export const opslagVan = (aan: readonly string[], nu: number) => JSON.stringify({ versie: VERSIE, tijd: nu, aan });

/** The categories of a stored choice of this version that is less than a year old, or null without one. The head script
 * reads the same rules; test_toestemming.mjs holds the two against each other. */
export function leesKeuze(ruw: string | null, nu: number): string[] | null {
	try {
		const k = JSON.parse(ruw ?? "null");
		if (!k || k.versie !== VERSIE || !(nu - k.tijd < GELDIG_MS) || !Array.isArray(k.aan)) return null;
		return k.aan.filter((x: unknown) => typeof x === "string" && Object.hasOwn(SIGNALEN, x));
	} catch {
		return null;
	}
}

/** The state on the html element: the banner asks, stands open from the footer or has its choice. */
export const STAND = { vraag: "vraag", open: "open", gekozen: "gekozen" } as const;

/* The inline script in the head. It sets every signal to denied and reads a stored choice of this version that is less
than a year old. Only when that choice turns a category on does it send the update and load Tag Manager. Then it
marks the html element: data-toestemming says whether the banner asks, data-toestemming-aan lists what is on. */
export function kopScript(src: string): string {
	const c = { signalen: SIGNALEN, opslag: OPSLAG, versie: VERSIE, geldig: GELDIG_MS, stand: STAND, src };
	return `(() => {
	const c = ${JSON.stringify(c)};
	const w = window;
	w.dataLayer = w.dataLayer || [];
	w.gtag = function () { w.dataLayer.push(arguments); };
	const zet = (aan) => Object.fromEntries(Object.entries(c.signalen).flatMap(([k, s]) => s.map((n) => [n, aan.includes(k) ? "granted" : "denied"])));
	w.gtag("consent", "default", zet([]));
	let aan = null;
	try {
		const k = JSON.parse(w.localStorage.getItem(c.opslag));
		if (k && k.versie === c.versie && Date.now() - k.tijd < c.geldig && Array.isArray(k.aan)) aan = k.aan.filter((x) => typeof x === "string" && Object.hasOwn(c.signalen, x));
	} catch {}
	const h = document.documentElement;
	h.dataset.toestemming = aan ? c.stand.gekozen : c.stand.vraag;
	h.dataset.toestemmingAan = (aan || []).join(" ");
	if (!aan || !aan.length) return;
	w.gtag("consent", "update", zet(aan));
	w.gtag("js", new Date());
	const s = document.createElement("script");
	s.async = true;
	s.src = c.src;
	document.head.appendChild(s);
})();`;
}

/** The titles of the widgets in widget area Cookies: the text above the choices plus one per category. */
export const WIDGETS = { uitleg: "Cookiemelding", statistieken: "Statistieken", marketing: "Marketing" } as const;
export const WIDGET_AREA = "cookies";

interface Widget {
	type: string;
	title?: string | null;
	content?: unknown;
}

export type Melding = Record<keyof typeof WIDGETS, PtBlok[]>;

const heeftTekst = (blokken: PtBlok[]) =>
	blokken.some((b) => (b.children ?? []).some((s) => typeof s.text === "string" && s.text.trim()));

/** The texts of the banner, or null when one of its widgets is missing or empty: without them it says too little. */
export function meldingVan(widgets: readonly Widget[] | undefined): Melding | null {
	const uit: Partial<Melding> = {};
	for (const [sleutel, titel] of Object.entries(WIDGETS) as [keyof typeof WIDGETS, string][]) {
		const widget = (widgets ?? []).find((w) => w.type === "content" && w.title?.trim() === titel);
		const blokken = Array.isArray(widget?.content) ? (widget.content as PtBlok[]) : [];
		if (!heeftTekst(blokken)) return null;
		uit[sleutel] = blokken;
	}
	return uit as Melding;
}
