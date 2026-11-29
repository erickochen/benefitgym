/* The cookie banner: a choice is stored, goes to Consent Mode as an update plus an event, expires the cookies of every
category it leaves off and loads Tag Manager once something is on. When nothing is on any more while Tag Manager runs,
the page loads again without it. A page back from the back-forward cache or a change in another tab reads the stored
choice again. Zelf kiezen shows the boxes of the second layer. The button in the footer opens the banner again with
the stored choice ticked; Escape closes it then. */
import {
	CATEGORIEEN,
	KEUZE_EVENT,
	leesKeuze,
	OPSLAG,
	opslagVan,
	signalenVan,
	STAND,
	teVerlopen,
	verloopRegels,
} from "../toestemming";

declare global {
	interface Window {
		dataLayer?: unknown[];
		gtag?: (...args: unknown[]) => void;
	}
}

// What a keyboard can reach, for the first stop after the banner once it closes.
const BEREIKBAAR =
	"a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])";

export function zetToestemming(vak: HTMLElement, status: HTMLElement | null, teksten: { bewaard: string }) {
	const html = document.documentElement;
	// Without the head script there is no Tag Manager and nothing to choose.
	if (!html.dataset.toestemming) return;
	const kop = vak.querySelector<HTMLElement>("#toestemming-kop");
	const keuze = vak.querySelector<HTMLElement>("#toestemming-keuze");
	const kiezen = vak.querySelector<HTMLButtonElement>("[aria-controls='toestemming-keuze']");
	const vakjes = [...vak.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
	const openers = [...document.querySelectorAll<HTMLButtonElement>("[data-toestemming-open]")];
	let opener: HTMLElement | null = null;

	const zetOpeners = (open: boolean) => {
		for (const knop of openers) knop.setAttribute("aria-expanded", String(open));
	};

	// The second layer with the boxes, shown or hidden together with the state of its button.
	const zetKeuze = (open: boolean) => {
		if (keuze) keuze.hidden = !open;
		kiezen?.setAttribute("aria-expanded", String(open));
	};
	kiezen?.addEventListener("click", () => zetKeuze(Boolean(keuze?.hidden)));

	// The focus moves on to the first element after the banner that takes it, such as the first button of the bar; a
	// hidden one does not, so the loop goes on past it.
	const naarVolgende = () => {
		for (const el of document.querySelectorAll<HTMLElement>(BEREIKBAAR)) {
			if (vak.contains(el) || !(vak.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
			el.focus({ preventScroll: true });
			if (document.activeElement === el) return;
		}
	};

	// The focus goes back to the footer button that opened the banner, or else on to what follows it, without scrolling.
	const sluit = () => {
		const binnen = vak.contains(document.activeElement);
		html.dataset.toestemming = STAND.gekozen;
		zetOpeners(false);
		zetKeuze(false);
		if (opener) opener.focus({ preventScroll: true });
		else if (binnen) naarVolgende();
		opener = null;
	};

	// Opened again from the footer the banner shows the second layer with the stored choice ticked.
	const open = (knop: HTMLElement) => {
		const aan = (html.dataset.toestemmingAan ?? "").split(" ");
		for (const vakje of vakjes) vakje.checked = aan.includes(vakje.name);
		if (html.dataset.toestemming === STAND.gekozen) html.dataset.toestemming = STAND.open;
		opener = knop;
		zetOpeners(true);
		zetKeuze(true);
		kop?.focus({ preventScroll: true });
	};

	const src = vak.dataset.gtm;
	const tagManagerLaadt = () => Boolean(src) && [...document.scripts].some((s) => s.src === src);

	// The container loads once per page: the head script may have loaded it already for a stored choice.
	const laadTagManager = () => {
		if (!src || tagManagerLaadt()) return;
		window.gtag?.("js", new Date());
		const script = document.createElement("script");
		script.async = true;
		script.src = src;
		document.head.appendChild(script);
	};

	/* A choice on this page: the update, the event, the cookies of every category it leaves off plus Tag Manager for
	what is on. With nothing on while Tag Manager runs the page loads again, since a loaded container could still send
	something; the return says so. */
	const pasToe = (aan: string[]): boolean => {
		window.gtag?.("consent", "update", signalenVan(aan));
		window.dataLayer?.push({ event: KEUZE_EVENT });
		const namen = document.cookie.split(";").map((c) => c.split("=")[0].trim());
		for (const naam of teVerlopen(namen, aan)) {
			for (const regel of verloopRegels(naam, location.hostname)) document.cookie = regel;
		}
		if (!aan.length && tagManagerLaadt()) {
			location.reload();
			return false;
		}
		if (aan.length) laadTagManager();
		html.dataset.toestemmingAan = aan.join(" ");
		return true;
	};

	const kies = (aan: string[]) => {
		// Without storage the choice holds for this page only.
		try {
			localStorage.setItem(OPSLAG, opslagVan(aan, Date.now()));
		} catch {}
		if (!pasToe(aan)) return;
		sluit();
		// The line empties first, so the same message twice in a row is heard twice.
		if (!status) return;
		status.textContent = "";
		requestAnimationFrame(() => {
			status.textContent = teksten.bewaard;
		});
	};

	/* The stored choice again, after a return from the back-forward cache or a change in another tab. A missing or
	unreadable choice counts as nothing on. A banner that still asks closes once another tab chose. */
	const herlees = () => {
		let opgeslagen: string | null = null;
		try {
			opgeslagen = localStorage.getItem(OPSLAG);
		} catch {}
		const gekozen = leesKeuze(opgeslagen, Date.now());
		const aan = gekozen ?? [];
		const nu = (html.dataset.toestemmingAan ?? "").split(" ").filter(Boolean);
		// The same categories need no update, but a banner that still asks closes all the same.
		const zelfde = aan.length === nu.length && aan.every((c) => nu.includes(c));
		if (!zelfde && !pasToe(aan)) return;
		if (gekozen && html.dataset.toestemming === STAND.vraag) sluit();
	};
	window.addEventListener("pageshow", (e) => {
		if (e.persisted) herlees();
	});
	window.addEventListener("storage", (e) => {
		if (e.key === OPSLAG || e.key === null) herlees();
	});

	const keuzes: Record<string, () => string[]> = {
		weigeren: () => [],
		opslaan: () => vakjes.filter((vakje) => vakje.checked).map((vakje) => vakje.name),
		accepteren: () => [...CATEGORIEEN],
	};
	for (const knop of vak.querySelectorAll<HTMLButtonElement>("[data-keuze]")) {
		const lijst = keuzes[knop.dataset.keuze ?? ""];
		if (lijst) knop.addEventListener("click", () => kies(lijst()));
	}

	for (const knop of openers) {
		knop.addEventListener("click", () => (html.dataset.toestemming === STAND.open ? sluit() : open(knop)));
	}

	// A banner opened again closes on Escape and keeps the choice; the first time it waits for one.
	vak.addEventListener("keydown", (e) => {
		if (e.key !== "Escape" || html.dataset.toestemming !== STAND.open) return;
		e.preventDefault();
		sluit();
	});
	zetOpeners(html.dataset.toestemming !== STAND.gekozen);
}
