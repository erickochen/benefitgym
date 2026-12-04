/* A form of the forms plugin: the browser checks every field with the Dutch message of the field, then the form goes
as JSON to the submit route with its files as base64 plus the Turnstile token. The three boxes of a date go as one
date. The button turns a ring while it goes. Once it arrived the form makes way for its confirmation with the sentence
from the panel. */
import { type Deel, type Fout, leesDatum, vandaagVan } from "../datum";

// The answer of the submit route, as the plugin's own client reads it.
interface Antwoord {
	success?: boolean;
	message?: string;
	errors?: { field: string; message: string }[];
}

const TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// How long a send waits for Turnstile to hand its token over, unless Turnstile asks the visitor something.
const TOKEN_WACHT = 10000;
const TOKEN_STAP = 100;
// The width of the normal widget; a narrower form gets the compact one.
const TURNSTILE_BREED = 300;
// A file without a type goes as plain bytes; String.fromCharCode takes this many characters at once.
const BINAIR = "application/octet-stream";
const STUK = 0x8000;

interface Bestand {
	filename: string;
	contentType: string;
	bytes: string;
}

function naarBase64(bytes: Uint8Array): string {
	let binair = "";
	for (let i = 0; i < bytes.length; i += STUK) binair += String.fromCharCode(...bytes.subarray(i, i + STUK));
	return btoa(binair);
}

interface Turnstile {
	render(element: HTMLElement, opties: Record<string, unknown>): string;
	reset(widget: string): void;
}
let turnstileLaden: Promise<Turnstile> | null = null;
function laadTurnstile(): Promise<Turnstile> {
	const w = window as unknown as { turnstile?: Turnstile };
	if (w.turnstile) return Promise.resolve(w.turnstile);
	turnstileLaden ??= new Promise((klaar, mis) => {
		const script = document.createElement("script");
		script.src = TURNSTILE;
		script.async = true;
		script.onload = () => (w.turnstile ? klaar(w.turnstile) : mis(new Error("geen turnstile")));
		script.onerror = () => {
			turnstileLaden = null;
			mis(new Error("turnstile laadt niet"));
		};
		document.head.appendChild(script);
	});
	return turnstileLaden;
}

type Invoer = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function zetFormulier(
	form: HTMLFormElement,
	meldingen: Record<string, string>,
	teksten: Record<"mis" | Exclude<Fout, "leeg">, string>,
) {
	const knop = form.querySelector<HTMLButtonElement>(".formulier-knop");
	// The text style of a message, the small one of the form.
	const stijl = form.dataset.fout ?? "";
	// A box of a date has no name of its own: it stands for its date.
	const naamVan = (veld: Invoer) => veld.dataset.datum ?? veld.name;
	// Under the worker types the field types do not fit Element as a query type, so the query goes through HTMLElement.
	const invoer = () =>
		([...form.querySelectorAll<HTMLElement>("input, textarea, select")] as unknown as Invoer[]).filter(
			(e) => e.type !== "hidden" && Boolean(naamVan(e)),
		);

	// The part a field's message hangs in: its own field, or the fieldset of a choice of tiles or a date.
	const deelVan = (veld: Invoer) =>
		veld.closest<HTMLElement>(".formulier-keuze, .formulier-veld") ?? veld.parentElement;
	const foutId = (veld: Invoer) => `${form.dataset.formulier}-${naamVan(veld)}-fout`;
	const melding = (veld: Invoer) => meldingen[veld.name] ?? veld.validationMessage;

	// A date writes itself into its hidden field. While it is wrong, its message sits on the box the browser jumps to,
	// so the form does not go. Gives that message, or nothing for a date that may go.
	const datumVan = (veld: Invoer) =>
		veld.dataset.datum ? veld.closest<HTMLFieldSetElement>(".formulier-datum") : null;
	const keurDatum = (vak: HTMLFieldSetElement) => {
		const delen = [...vak.querySelectorAll<HTMLInputElement>("input[data-deel]")];
		const waarden = Object.fromEntries(delen.map((d) => [d.dataset.deel, d.value])) as Record<Deel, string>;
		const uitslag = leesDatum(waarden, vandaagVan(new Date()), vak.dataset.verplicht !== undefined);
		const verborgen = vak.querySelector<HTMLInputElement>("input[type=hidden]");
		if (verborgen) verborgen.value = uitslag.iso;
		const tekst = !uitslag.fout
			? ""
			: uitslag.fout === "leeg"
				? (meldingen[verborgen?.name ?? ""] ?? teksten.onvolledig)
				: teksten[uitslag.fout];
		for (const d of delen) d.setCustomValidity(d.dataset.deel === uitslag.deel ? tekst : "");
		return tekst;
	};
	const datums = [...form.querySelectorAll<HTMLFieldSetElement>(".formulier-datum")];
	for (const vak of datums) keurDatum(vak);

	// The first message in the form is the one a screen reader announces.
	const kondig = () => {
		const fouten = [...form.querySelectorAll<HTMLElement>(".formulier-fout:not(.formulier-mis)")];
		fouten.forEach((p, i) => (i === 0 ? p.setAttribute("role", "alert") : p.removeAttribute("role")));
	};
	const toon = (veld: Invoer, tekst: string) => {
		const deel = deelVan(veld);
		if (!deel) return;
		const id = foutId(veld);
		let p = document.getElementById(id);
		if (!p) {
			p = document.createElement("p");
			p.id = id;
			p.className = `formulier-fout ${stijl}`;
			deel.appendChild(p);
		}
		p.textContent = tekst;
		deel.classList.add("fout");
		for (const v of groepVan(veld)) {
			v.setAttribute("aria-invalid", "true");
			v.setAttribute("aria-describedby", [v.dataset.hulp, id].filter(Boolean).join(" "));
		}
	};
	const wis = (veld: Invoer) => {
		document.getElementById(foutId(veld))?.remove();
		deelVan(veld)?.classList.remove("fout");
		for (const v of groepVan(veld)) {
			v.removeAttribute("aria-invalid");
			if (v.dataset.hulp) v.setAttribute("aria-describedby", v.dataset.hulp);
			else v.removeAttribute("aria-describedby");
		}
	};
	// A choice of tiles is one field: its message sits on one dot, the choice on another. The boxes of a date are one
	// field too.
	const groepVan = (veld: Invoer): Invoer[] =>
		veld instanceof HTMLInputElement && (veld.type === "radio" || datumVan(veld))
			? invoer().filter((v) => naamVan(v) === naamVan(veld))
			: [veld];

	// A field with a message checks itself again. A date that is still wrong only takes its new message once the
	// visitor leaves a box, so it does not change while they type.
	const keur = (veld: Invoer, verlaten = false) => {
		const vak = datumVan(veld);
		if (vak) {
			const tekst = keurDatum(vak);
			const eerste = groepVan(veld).find((v) => v.validationMessage);
			if (!tekst) {
				wis(veld);
				kondig();
			} else if (verlaten && eerste) toon(eerste, tekst);
			return;
		}
		for (const v of groepVan(veld)) v.setCustomValidity("");
		if (veld.validity.valid) {
			wis(veld);
			kondig();
			return;
		}
		if (meldingen[veld.name]) veld.setCustomValidity(meldingen[veld.name]);
	};

	// The browser fires invalid on each field that fails as the form is sent.
	form.addEventListener(
		"invalid",
		(e) => {
			const veld = e.target as Invoer;
			if (meldingen[veld.name]) veld.setCustomValidity(meldingen[veld.name]);
			toon(veld, melding(veld));
			kondig();
		},
		true,
	);
	form.addEventListener("input", (e) => {
		const veld = e.target as Invoer;
		if (!naamVan(veld)) return;
		terug();
		const vak = datumVan(veld);
		if (deelVan(veld)?.classList.contains("fout")) keur(veld);
		else if (vak) keurDatum(vak);
		else for (const v of groepVan(veld)) v.setCustomValidity("");
	});
	form.addEventListener("change", (e) => {
		const veld = e.target as Invoer;
		if (naamVan(veld) && deelVan(veld)?.classList.contains("fout")) keur(veld);
	});
	form.addEventListener("focusout", (e) => {
		const veld = e.target as Invoer;
		if (naamVan(veld) && deelVan(veld)?.classList.contains("fout")) keur(veld, true);
	});

	// The button turns a ring while the form goes.
	const zetKnop = (draait: boolean) => {
		if (!knop) return;
		knop.classList.toggle("bezig", draait);
		if (draait) knop.setAttribute("aria-busy", "true");
		else knop.removeAttribute("aria-busy");
	};
	// A field that changes while the form goes makes the answer stale, so the form does not confirm it.
	let gewijzigd = false;
	const terug = () => {
		form.querySelector(".formulier-mis")?.remove();
		if (bezig) gewijzigd = true;
	};
	const mis = () => {
		zetKnop(false);
		if (!knop || form.querySelector(".formulier-mis")) return;
		const p = document.createElement("p");
		p.className = `formulier-fout formulier-mis ${stijl}`;
		p.setAttribute("role", "alert");
		p.textContent = teksten.mis;
		knop.insertAdjacentElement("afterend", p);
	};

	// Once the form arrived it makes way for its confirmation. The heading takes the focus from the form, which also
	// scrolls the confirmation into view; a visitor who moved on during the send keeps their place.
	const mal = form.querySelector<HTMLTemplateElement>(".formulier-bevestiging-mal");
	const opnieuw = () => {
		form.querySelector(".formulier-bevestiging")?.remove();
		form.classList.remove("verstuurd");
		form.reset();
		for (const v of invoer()) wis(v);
		// A reset leaves a hidden field as the script wrote it, so each date writes itself again.
		for (const vak of datums) keurDatum(vak);
		// A token that did not come while the form was hidden gets a fresh challenge now the form shows again.
		if (!token) vernieuw();
		form.querySelector<HTMLElement>(".formulier-stip, .formulier-invoer")?.focus();
	};
	const bevestig = (zin: string) => {
		if (!mal) return;
		const deel = document.importNode(mal.content, true);
		const kop = deel.querySelector<HTMLElement>("h3");
		const regel = deel.querySelector<HTMLElement>(".formulier-bevestiging-zin");
		// The sentence describes the heading, so a screen reader reads both as the focus lands.
		if (zin && regel) {
			regel.textContent = zin;
			regel.id = `${form.dataset.formulier}-bevestiging-zin`;
			kop?.setAttribute("aria-describedby", regel.id);
		} else regel?.remove();
		deel.querySelector(".formulier-opnieuw")?.addEventListener("click", opnieuw);
		const actief = document.activeElement;
		form.appendChild(deel);
		form.classList.add("verstuurd");
		if (!actief || actief === document.body || form.contains(actief)) kop?.focus();
	};

	// Turnstile only shows when it has something to ask.
	const vak = form.querySelector<HTMLElement>(".formulier-turnstile");
	let token = "";
	// The box joins the form once Turnstile asks and keeps its place until the next challenge.
	let vraagt = false;
	// A token holds for one send, so after each send the widget fetches a fresh one.
	let vernieuw = () => {};
	if (vak?.dataset.sitekey) {
		laadTurnstile()
			.then((t) => {
				const widget = t.render(vak, {
					sitekey: vak.dataset.sitekey,
					appearance: "interaction-only",
					size: form.clientWidth < TURNSTILE_BREED ? "compact" : "normal",
					"refresh-expired": "auto",
					callback: (waarde: string) => (token = waarde),
					"expired-callback": () => (token = ""),
					"before-interactive-callback": () => {
						vraagt = true;
						vak.classList.add("vraagt");
					},
					"after-interactive-callback": () => (vraagt = false),
					// A challenge that fails or runs out of time asks nothing, so a waiting send falls back to its limit.
					"timeout-callback": () => (vraagt = false),
					"error-callback": () => (vraagt = false),
				});
				vernieuw = () => {
					token = "";
					vraagt = false;
					vak.classList.remove("vraagt");
					t.reset(widget);
				};
			})
			.catch(() => {});
	}
	const wachtOpToken = async () => {
		if (!vak?.dataset.sitekey) return true;
		for (let gewacht = 0; !token && (vraagt || gewacht < TOKEN_WACHT); gewacht += vraagt ? 0 : TOKEN_STAP)
			await new Promise((r) => setTimeout(r, TOKEN_STAP));
		return Boolean(token);
	};

	let bezig = false;
	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		// A form that goes waits for its answer before it goes again.
		if (bezig) return;
		bezig = true;
		gewijzigd = false;
		form.querySelector(".formulier-mis")?.remove();
		zetKnop(true);
		try {
			if (!(await wachtOpToken())) throw new Error("geen token");
			const data: Record<string, unknown> = {};
			const files: Record<string, Bestand> = {};
			let formId = "";
			for (const [naam, waarde] of new FormData(form)) {
				if (typeof waarde !== "string") {
					// An empty file input still sends a file without a name or bytes.
					if (waarde.size > 0) {
						const bytes = naarBase64(new Uint8Array(await waarde.arrayBuffer()));
						files[naam] = { filename: waarde.name, contentType: waarde.type || BINAIR, bytes };
					}
				} else if (naam === "formId") formId = waarde;
				else if (naam in data) data[naam] = [...([] as unknown[]).concat(data[naam]), waarde];
				else data[naam] = waarde;
			}
			if (token) data["cf-turnstile-response"] = token;
			const verzoek = fetch(form.action, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(Object.keys(files).length ? { formId, data, files } : { formId, data }),
			});
			if (token) vernieuw();
			const r = await verzoek;
			const body = (await r.json().catch(() => ({}))) as { data?: Antwoord } & Antwoord;
			const antwoord = body.data ?? body;
			if (antwoord.success) {
				zetKnop(false);
				if (!gewijzigd) bevestig(antwoord.message ?? "");
				return;
			}
			// A field the plugin refuses gets its own message; anything else is one line below the button.
			const velden = (antwoord.errors ?? []).flatMap((f) =>
				invoer()
					.filter((v) => naamVan(v) === f.field)
					.slice(0, 1),
			);
			if (!velden.length || velden.some((v) => !meldingen[naamVan(v)])) throw new Error("onbekende fout");
			zetKnop(false);
			for (const v of velden) toon(v, meldingen[naamVan(v)]);
			kondig();
		} catch {
			mis();
		} finally {
			bezig = false;
		}
	});
}
