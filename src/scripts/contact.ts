import { PANEEL_OPEN, vergrendel } from "./mobiel";

/* The contact card. The tab plus the handset open and close it; Escape, the cross, a tap outside plus focus that leaves
close it. Opened from the bar of the column it works like the menu: the page stops scrolling and the bar turns white. */
export function zetContact() {
	const kaart = document.getElementById("contact-kaart");
	if (!kaart) return;
	const menu = document.querySelector<HTMLElement>(".menu");
	const naam = document.getElementById("contact-kaart-naam");
	const openers = [...document.querySelectorAll<HTMLButtonElement>(`[aria-controls="${kaart.id}"]`)];
	const hoorn = openers.find((k) => k.classList.contains("menu-hoorn"));
	const inBalk = () => Boolean(hoorn?.getClientRects().length);
	const open = () => kaart.classList.contains("open");
	let herstel: (() => void) | null = null;
	let geopendInBalk = false;

	const zet = (aan: boolean) => {
		if (aan === open()) return;
		if (aan) document.dispatchEvent(new CustomEvent(PANEEL_OPEN, { detail: kaart }));
		kaart.classList.toggle("open", aan);
		for (const k of openers) k.setAttribute("aria-expanded", String(aan));
		geopendInBalk = aan && inBalk();
		if (geopendInBalk) {
			const ontgrendel = vergrendel();
			menu?.classList.add("open");
			herstel = () => {
				ontgrendel();
				menu?.classList.remove("open");
			};
		} else {
			herstel?.();
			herstel = null;
		}
	};
	// Closing drops focus that sat in the card. It goes back to the button on screen then, plus always after Escape.
	const sluit = (naarKnop: boolean) => {
		const binnen = kaart.contains(document.activeElement);
		zet(false);
		if (naarKnop || binnen) openers.find((k) => k.getClientRects().length)?.focus();
	};
	for (const knop of openers)
		knop.addEventListener("click", () => {
			if (open()) return sluit(false);
			zet(true);
			naam?.focus({ preventScroll: true });
		});
	kaart.querySelector(".contact-sluit")?.addEventListener("click", () => sluit(true));
	document.addEventListener("keydown", (e) => {
		if (e.key !== "Escape" || !open()) return;
		e.preventDefault();
		sluit(true);
	});
	document.addEventListener("pointerdown", (e) => {
		const doel = e.target as Node;
		if (open() && !kaart.contains(doel) && !openers.some((k) => k.contains(doel))) sluit(false);
	});
	kaart.addEventListener("focusout", () => {
		setTimeout(() => {
			const nu = document.activeElement;
			if (!nu || nu === document.body || kaart.contains(nu) || openers.includes(nu as HTMLButtonElement)) return;
			zet(false);
		}, 0);
	});
	document.addEventListener(PANEEL_OPEN, (e) => {
		if ((e as CustomEvent).detail !== kaart) zet(false);
	});
	// A window that crosses 1242 swaps the handset for the tab, so the card closes along with its lock on the page.
	addEventListener("resize", () => {
		if (open() && inBalk() !== geopendInBalk) zet(false);
	});
}
