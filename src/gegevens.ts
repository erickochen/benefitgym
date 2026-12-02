// The facts of the gym as the footer, the structured data, llms.txt plus the contact card show them, from the list
// Gegevens and Social. No runtime import here, so the generator in the content scripts reads the same rules.
import type { ImageValue } from "emdash";

/** The one entry of the list Gegevens, read on this slug. */
export const GEGEVENS_SLUG = "benefit-gym";

export interface GegevensData {
	naam?: string;
	andere_naam?: string;
	straat?: string;
	postcode?: string;
	plaats?: string;
	provincie?: string;
	land?: string;
	telefoon?: string;
	email?: string;
	contact_foto?: ImageValue;
	contact_rol?: string;
	contact_naam?: string;
	contact_tekst?: string;
	contact_email?: string;
	oprichtingsjaar?: string;
	prijsbereik?: string;
	breedtegraad?: number;
	lengtegraad?: number;
	kaartlink?: string;
	llms_inleiding?: string;
	tag_manager?: string;
}

// The country code a number typed the Dutch way, with its trunk zero, belongs to.
const LANDCODE = "+31";

/** A phone number as typed, in international form for a link plus the structured data: "073 123 4567" gives +31731234567. */
export function internationaal(telefoon: string): string {
	const cijfers = telefoon.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
	if (cijfers.startsWith("+")) return cijfers;
	if (cijfers.startsWith("00")) return `+${cijfers.slice(2)}`;
	if (cijfers.startsWith("0")) return `${LANDCODE}${cijfers.slice(1)}`;
	return cijfers;
}

export interface AdresRegel {
	tekst: string;
	href?: string;
}

/** The address lines of the footer: street, postcode with place plus the phone as a link. */
export function adresRegels(g: GegevensData | undefined): AdresRegel[] {
	if (!g) return [];
	const regels: AdresRegel[] = [];
	if (g.straat) regels.push({ tekst: g.straat });
	if (g.plaats) regels.push({ tekst: [g.postcode, g.plaats].filter(Boolean).join(" ") });
	if (g.telefoon) regels.push({ tekst: g.telefoon, href: `tel:${internationaal(g.telefoon)}` });
	return regels;
}

export type ContactSoort = "whatsapp" | "bellen" | "mail" | "adres";

export interface ContactRij {
	soort: ContactSoort;
	/** The fact below the label; WhatsApp shows none. */
	waarde?: string;
	href?: string;
	/** WhatsApp plus the map open in their own tab. */
	nieuw: boolean;
}

/** The rows of the contact card in order. A row whose fact is empty stays out; the address without a map is no link. */
export function contactRijen(g: GegevensData | undefined): ContactRij[] {
	if (!g) return [];
	const rijen: ContactRij[] = [];
	if (g.telefoon) {
		const nummer = internationaal(g.telefoon);
		rijen.push({ soort: "whatsapp", href: `https://wa.me/${nummer.replace(/^\+/, "")}`, nieuw: true });
		rijen.push({ soort: "bellen", waarde: g.telefoon, href: `tel:${nummer}`, nieuw: false });
	}
	const email = g.contact_email?.trim();
	if (email) rijen.push({ soort: "mail", waarde: email, href: `mailto:${email}`, nieuw: false });
	const adres = [g.straat, g.plaats].filter(Boolean).join(", ");
	if (adres) rijen.push({ soort: "adres", waarde: adres, href: g.kaartlink || undefined, nieuw: Boolean(g.kaartlink) });
	return rijen;
}

// Social holds handles; the profile addresses are built from them. A full address or a leading @ is taken as typed.
const profiel = (handle: string | undefined, bouw: (h: string) => string) => {
	const schoon = handle?.trim().replace(/^@/, "");
	return !schoon ? undefined : /^https?:\/\//.test(schoon) ? schoon : bouw(schoon);
};

/** The profiles the footer links plus the structured data name, in that order. */
export function profielen(social: { instagram?: string; facebook?: string } | undefined) {
	return [
		{ netwerk: "instagram" as const, href: profiel(social?.instagram, (h) => `https://www.instagram.com/${h}/`) },
		{ netwerk: "facebook" as const, href: profiel(social?.facebook, (h) => `https://www.facebook.com/${h}`) },
	].filter((p): p is { netwerk: "instagram" | "facebook"; href: string } => Boolean(p.href));
}
