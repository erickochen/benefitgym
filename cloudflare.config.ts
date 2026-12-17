import { bindings, defineConfig, triggers } from "cf/config";

// The mode of `astro dev`; a build runs in production mode.
const DEV = "development";
// The host of the fonts plus the drawings in production.
const STATIC = "https://static.benefitgym.nl";

export default defineConfig(({ mode }) => ({
	worker: {
		name: "benefitgym",
		compatibilityDate: "2026-02-24",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "./src/worker.ts",
		// The site only answers on its custom domain. A deploy makes the attached custom domains match this list.
		// The edge cache keys on the Worker version, so every deploy starts empty.
		workersDev: false,
		previewUrls: false,
		domains: ["benefitgym.nl"],
		// Errors plus console output go to Workers Logs. The log of every invocation stays off, as do traces.
		observability: {
			enabled: true,
			logs: { enabled: true, persist: true, invocationLogs: false },
			traces: { enabled: false },
		},
		// General maintenance cron trigger.
		triggers: [triggers.scheduled({ schedule: "* * * * *" })],
		// A binding without an id keeps the resource the deployed Worker already has.
		env: {
			EMDASH_SITE_URL: bindings.text("https://benefitgym.nl"),
			// Under `astro dev` the value comes from .dev.vars, which only fills secrets, so each checkout serves its own.
			STATIC_URL: mode === DEV ? bindings.secret() : bindings.text(STATIC),
			// A Worker secret that the site code reads. EmDash reads EMDASH_ENCRYPTION_KEY by itself.
			INDEXNOW_KEY: bindings.secret(),
			DB: bindings.d1({ name: "benefitgym-site" }),
			MEDIA: bindings.r2({ name: "benefitgym-media" }),
			// Query results of EmDash.
			CACHE: bindings.kv({}),
			// Outgoing mail through Cloudflare Email Sending.
			EMAIL: bindings.sendEmail({}),
			// Sandboxed plugins require Worker Loader, available on Workers paid plans.
			LOADER: bindings.workerLoader(),
		},
	},
}));
