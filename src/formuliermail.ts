// The mail of the forms plugin in Dutch. The plugin writes it in English in a fixed shape; a mail in any other shape
// goes out as it came.
import { MAIL } from "./teksten";

// The plugin that sends the mail, plus the parts of its shape.
export const FORMULIEREN = "emdash-forms";
const ONDERWERP = "New submission: ";
const kopVan = (naam: string) => `New submission for "${naam}"`;
const VERSTUURD = /^Submitted at: (\S+)$/;
const BIJLAGEN = "Attached files:";
// The moment in the clock of Schijndel, such as 3 december 2026 om 14:05.
const MOMENT = new Intl.DateTimeFormat("nl-NL", {
	dateStyle: "long",
	timeStyle: "short",
	timeZone: "Europe/Amsterdam",
});
const BERICHT = `${MAIL.bericht}: `;
// A field holding a date, such as Geboortedatum: 2018-03-27, reads as 27 maart 2018.
const DATUMREGEL = /^(.+?): (\d{4}-\d{2}-\d{2})$/;
const DAG = new Intl.DateTimeFormat("nl-NL", { dateStyle: "long", timeZone: "UTC" });
const leesbaar = (regel: string) => {
	const [, label, iso] = DATUMREGEL.exec(regel) ?? [];
	const tijd = iso ? Date.parse(`${iso}T00:00:00Z`) : Number.NaN;
	// A day the calendar does not have would roll into the next month, so it stays as it came.
	return Number.isNaN(tijd) || !new Date(tijd).toISOString().startsWith(iso) ? regel : `${label}: ${DAG.format(tijd)}`;
};

interface Mail {
	subject: string;
	text: string;
}

// The name of the form becomes the subject. The field Bericht, the last of its form, opens the text without its label,
// the other fields follow with each date in words, then the moment it was sent.
export function inHetNederlands<T extends Mail>(mail: T): T {
	if (!mail.subject.startsWith(ONDERWERP)) return mail;
	const naam = mail.subject.slice(ONDERWERP.length);
	const regels = mail.text.split("\n");
	const moment = new Date(VERSTUURD.exec(regels.at(-1) ?? "")?.[1] ?? Number.NaN);
	const vorm = regels.length >= 4 && regels[0] === kopVan(naam) && regels[1] === "" && regels.at(-2) === "";
	if (!vorm || Number.isNaN(moment.getTime())) return mail;
	const velden = regels.slice(2, -2);
	if (velden.includes(BIJLAGEN)) return mail;
	const i = velden.findIndex((regel) => regel.startsWith(BERICHT));
	const bericht = i < 0 ? [] : [velden[i].slice(BERICHT.length), ...velden.slice(i + 1)];
	const overig = (i < 0 ? velden : velden.slice(0, i)).map(leesbaar);
	const blokken = [bericht, overig, [`${MAIL.verstuurd} ${MOMENT.format(moment)}`]].filter((blok) => blok.length);
	return { ...mail, subject: naam, text: blokken.map((blok) => blok.join("\n")).join("\n\n") };
}
