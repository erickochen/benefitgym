// A date typed in three boxes in the Dutch order: day, month and year. A month may also be its Dutch name.

export type Deel = "dag" | "maand" | "jaar";
export const DELEN: readonly Deel[] = ["dag", "maand", "jaar"];
// The longest value of each box in characters, which sets its width.
export const TEKENS: Record<Deel, number> = { dag: 2, maand: 2, jaar: 4 };

// What keeps a date from going: nothing filled in, a box left empty, a year without 4 digits, a date that does not
// exist or one still to come.
export type Fout = "leeg" | "onvolledig" | "jaartal" | "bestaat" | "toekomst";

export interface Uitslag {
	// The date as the forms plugin takes it, such as 2018-03-27; empty while the boxes hold no date.
	iso: string;
	fout?: Fout;
	// The box the browser jumps to for the message.
	deel?: Deel;
}

const MAANDEN = 12;
// Any year serves to name the months.
const NAAMJAAR = 2000;
const JAARTAL = /^\d{4}$/;
const GETAL = /^\d{1,2}$/;

// Each month by its full and its short Dutch name, such as maart and mrt.
const NAMEN = new Map<string, number>();
for (const month of ["long", "short"] as const) {
	const vorm = new Intl.DateTimeFormat("nl-NL", { month, timeZone: "UTC" });
	for (let m = 0; m < MAANDEN; m++) NAMEN.set(vorm.format(Date.UTC(NAAMJAAR, m, 1)).replace(/\./g, ""), m + 1);
}

const tweeCijfers = (n: number) => String(n).padStart(2, "0");

// Today in the clock of the browser, written as a date the plugin takes.
export const vandaagVan = (nu: Date) =>
	`${nu.getFullYear()}-${tweeCijfers(nu.getMonth() + 1)}-${tweeCijfers(nu.getDate())}`;

// The three boxes as one date, held against today. A date that may stay empty passes with nothing in it.
export function leesDatum(waarden: Record<Deel, string>, vandaag: string, verplicht: boolean): Uitslag {
	const [dag, maand, jaar] = DELEN.map((deel) => waarden[deel].trim());
	if (!dag && !maand && !jaar) return verplicht ? { iso: "", fout: "leeg", deel: "dag" } : { iso: "" };
	const open = DELEN.find((deel) => !waarden[deel].trim());
	if (open) return { iso: "", fout: "onvolledig", deel: open };
	if (!JAARTAL.test(jaar)) return { iso: "", fout: "jaartal", deel: "jaar" };
	const d = GETAL.test(dag) ? Number(dag) : Number.NaN;
	const m = GETAL.test(maand) ? Number(maand) : (NAMEN.get(maand.toLowerCase()) ?? Number.NaN);
	const j = Number(jaar);
	const datum = new Date(Date.UTC(j, m - 1, d));
	if (datum.getUTCFullYear() !== j || datum.getUTCMonth() !== m - 1 || datum.getUTCDate() !== d)
		return { iso: "", fout: "bestaat", deel: m >= 1 && m <= MAANDEN ? "dag" : "maand" };
	const iso = `${jaar}-${tweeCijfers(m)}-${tweeCijfers(d)}`;
	return iso > vandaag ? { iso: "", fout: "toekomst", deel: "jaar" } : { iso };
}
