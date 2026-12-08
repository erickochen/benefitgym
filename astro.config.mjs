import cloudflare from "@astrojs/cloudflare";
import { cacheCloudflare } from "@astrojs/cloudflare/cache";
import react from "@astrojs/react";
import { d1, kvCache, r2, sandbox } from "@emdash-cms/cloudflare";
import { cloudflareEmail } from "@emdash-cms/cloudflare/plugins";
import { formsPlugin } from "@emdash-cms/plugin-forms";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import emdash from "emdash/astro";
import { PAGINA_COLLECTIES } from "./src/collecties.mjs";
import { DASHBOARD_ADMIN, DASHBOARD_ID, DASHBOARD_VERSIE } from "./src/plugins/dashboard-id.mjs";
import { FORMULIERMAIL_ID, FORMULIERMAIL_VERSIE } from "./src/plugins/formuliermail-id.mjs";
import { PANEEL_ID, PANEEL_VERSIE } from "./src/plugins/paneel-id.mjs";
import { ZOEKMACHINES_ID, ZOEKMACHINES_VERSIE } from "./src/plugins/zoekmachines-id.mjs";

const pad = (bestand) => fileURLToPath(new URL(bestand, import.meta.url));

// The structured data of the site, as a native plugin in this repo.
const zoekmachines = {
	id: ZOEKMACHINES_ID,
	version: ZOEKMACHINES_VERSIE,
	format: "native",
	entrypoint: pad("./src/plugins/zoekmachines.ts"),
};

// The safety nets of the panel: one entry per single page collection, a name for every group.
const paneel = {
	id: PANEEL_ID,
	version: PANEEL_VERSIE,
	format: "native",
	entrypoint: pad("./src/plugins/paneel.ts"),
};

// The mail of a form in Dutch, as a native plugin on the hook before a mail goes out.
const formuliermail = {
	id: FORMULIERMAIL_ID,
	version: FORMULIERMAIL_VERSIE,
	format: "native",
	entrypoint: pad("./src/plugins/formuliermail.ts"),
};

// The table of pages on the dashboard of the admin, as a native plugin with a React widget.
const dashboard = {
	id: DASHBOARD_ID,
	version: DASHBOARD_VERSIE,
	format: "native",
	entrypoint: pad("./src/plugins/dashboard.ts"),
	adminEntry: pad(DASHBOARD_ADMIN),
};

// A cached page lives five minutes, then a day as a stale copy while it renders again in the background. A publish
// purges by tag, so the short lifetime only covers what changes outside the content API.
const VIJF_MINUTEN = 300;
const DAG = 86_400;
// The tag on every cached route that EmDash never purges by itself: the switch to clear everything at once.
const ALLES = "alles";
// The lists the sections read. Every route also carries the page collections, which the menu plus the footer link.
const PAGINAS = PAGINA_COLLECTIES;
const LIJSTEN = ["reviews", "vragen", "groepen", "cursusdata", "vakanties", "gegevens"];
const regel = (...tags) => ({ maxAge: VIJF_MINUTEN, swr: DAG, tags: [...tags, ALLES] });

// The hosts a page loads a script from: Tag Manager after consent, Turnstile on a form plus the schedule of SportBit.
const SCRIPT_HOSTS = [
	"https://www.googletagmanager.com",
	"https://challenges.cloudflare.com",
	"https://elitebenefitgym.sportbitapp.nl",
];

export default defineConfig({
	output: "server",
	// Scripts run from this site, by hash or from the hosts above. Images, frames plus requests stay open to any
	// HTTPS host, so content from the panel keeps working.
	security: {
		csp: {
			directives: [
				"default-src 'self'",
				"img-src 'self' https: data: blob:",
				"media-src 'self' https: blob:",
				"font-src 'self' https: data:",
				"connect-src 'self' https:",
				"frame-src 'self' https:",
				"object-src 'none'",
				"base-uri 'self'",
				"form-action 'self'",
				"frame-ancestors 'self'",
			],
			scriptDirective: { resources: ["'self'", ...SCRIPT_HOSTS] },
			// Inline styles stay allowed: the layout sets its sizes in style attributes and SportBit adds a style
			// element of its own.
			styleDirective: { resources: ["'self'", "https:", "'unsafe-inline'"] },
		},
	},
	adapter: cloudflare(),
	// Pages are cached at the edge in the Workers Cache. Every public route has a rule; the routes under /_emdash/ stay
	// out. The key file of IndexNow opts out in its own route, so a 404 from before its key is set never lingers.
	cache: { provider: cacheCloudflare() },
	routeRules: {
		"/": regel("home", ...PAGINAS, "reviews", "gegevens"),
		"/[slug]": regel(...PAGINAS, ...LIJSTEN),
		"/llms.txt": regel(...PAGINAS, "gegevens"),
		"/robots.txt": regel("emdash:settings"),
		"/favicon.ico": regel("emdash:settings"),
		"/sitemap.xml": regel("home", ...PAGINAS),
		"/sitemap-[collection].xml": regel("home", ...PAGINAS),
	},
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	integrations: [
		react(),
		emdash({
			database: d1({ binding: "DB", session: "auto", coalesce: true }),
			storage: r2({ binding: "MEDIA" }),
			// Query results in KV, so a render that does run reads less from D1.
			objectCache: kvCache({ binding: "CACHE" }),
			// A deployed site never migrates its own database: it answers 503 until `emdash migrate` has run. The dev
			// server migrates by itself.
			migrations: { runtime: "check", dev: "auto" },
			// Public HTML is the same for everyone; an editor gets an Edit button that opens the page fresh.
			toolbar: "client",
			// Around EmDash, where a page is whole: the policy of the page is finished there.
			middleware: { outer: "./src/buiten.ts" },
			admin: {
				// The language picker offers Dutch plus the English fallback instead of every language EmDash ships.
				locales: ["nl"],
				// The site has no comments, sections or bylines and imports nothing, so the sidebar leaves them out.
				hiddenNavItems: ["comments", "sections", "bylines", "import"],
			},
			sandboxRunner: sandbox(),
			// The dashboard widgets follow this order, so the pages come first.
			plugins: [
				dashboard,
				cloudflareEmail({
					from: { email: "website@benefitgym.nl", name: "Benefit Gym" },
				}),
				formsPlugin(),
				formuliermail,
				zoekmachines,
				paneel,
			],
		}),
	],
	devToolbar: { enabled: false },
});
