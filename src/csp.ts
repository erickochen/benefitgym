// The policy of a page. Astro writes its header before a page has rendered, so a component reports its inline script
// here and the outer middleware adds the hash once the page is whole.

export const KOP = "Content-Security-Policy";
const SCRIPTS = "script-src";
const ALGORITME = "SHA-256";
const INLINE = "'unsafe-inline'";

/** Reports the text of an inline script of this render. */
export function meldScript(locals: App.Locals, tekst: string): void {
	(locals.scripts ??= new Set()).add(tekst);
}

/** Reports that this render carries markup of another party with inline event handlers, such as onclick. */
export function meldHandlers(locals: App.Locals): void {
	locals.handlers = true;
}

/** The policy with inline event handlers allowed, for the one page that reported them. */
export const metHandlers = (kop: string) => metBronnen(kop, { "script-src-attr": [INLINE] });

/** The hash of an inline script, quoted the way a directive lists it. */
export async function hashVan(tekst: string): Promise<string> {
	const bytes = new Uint8Array(await crypto.subtle.digest(ALGORITME, new TextEncoder().encode(tekst)));
	return `'sha256-${btoa(String.fromCharCode(...bytes))}'`;
}

type Beleid = Map<string, string[]>;

const lees = (kop: string): Beleid =>
	new Map(
		kop
			.split(";")
			.map((deel) => deel.trim().split(/\s+/))
			.filter(([naam]) => naam)
			.map(([naam, ...waarden]) => [naam, waarden]),
	);

const schrijf = (beleid: Beleid) => [...beleid].map(([naam, waarden]) => [naam, ...waarden].join(" ")).join("; ");

/** The policy with extra sources on its directives; a directive it lacks is added. */
export function metBronnen(kop: string, extra: Record<string, string[]>): string {
	const beleid = lees(kop);
	for (const [naam, waarden] of Object.entries(extra)) {
		if (waarden.length) beleid.set(naam, [...new Set([...(beleid.get(naam) ?? []), ...waarden])]);
	}
	return schrijf(beleid);
}

/** The policy with every script of this site allowed, hashed or extra. */
export const metScripts = (kop: string, hashes: string[]) => metBronnen(kop, { [SCRIPTS]: hashes });
