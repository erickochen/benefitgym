# Benefit Gym

An illustrated gym website that the gym runs itself, built on EmDash and Cloudflare Workers.

Benefit Gym is a gym in Schijndel, the Netherlands. Since 2007 it has offered group classes for every age: fitness, MMA, yoga, self-defense and classes for kids. This repository is the code behind [benefitgym.nl](https://benefitgym.nl). The site follows its illustrated design to the pixel, while the gym edits every word, photo and form itself.

## The stack

- [EmDash](https://docs.emdashcms.com/), the open source CMS from Cloudflare, on [Astro](https://astro.build/) 7
- [Cloudflare Workers](https://developers.cloudflare.com/workers/) with D1 for content, R2 for media and KV for cached queries
- The EmDash forms plugin with Turnstile plus mail through Cloudflare Email Sending
- TypeScript, pnpm and Prettier

## Why this stack

**The gym runs it.** EmDash comes with a complete admin: drafts, revisions, scheduling, media, menus, users and forms. Text can also be edited right on the page. Code only handles layout, artwork and behavior, so a new sentence never needs a developer.

**There is no server.** One Worker serves the public pages, the admin and its API. The database, the media and the cache sit in the same Cloudflare account. Nothing needs patching or scaling. A merge to `main` deploys through Workers Builds.

**Fast by default.** Astro renders plain HTML with one small script per interactive part. React only runs inside the admin. Pages are cached at the edge and purged the moment something is published.

**Open source.** EmDash, Astro and the forms plugin are MIT licensed. The site builds on EmDash as a theme with plugins instead of a fork, so it moves along with every release.

## Built on top of EmDash

### An illustrated theme

A page is a stack of sections, most of them an illustration with the text fields on top. A layout file per page places each field at the exact position, width and type style of the design, at a width of 1242. Below that width the same elements reflow into a column grid for tablet and phone, so each field appears once in the HTML at every width.

The layout files and text styles are generated from the design and hold no text. Content lives in the database. Fonts and artwork are licensed or private, so they live in their own R2 bucket on a separate host instead of in this repository.

### Editing on the page

The visual editing of EmDash lets an editor click a text on the page and change it in place. A small script adds the length limit of the admin, with a counter beside the field.

### Forms

The forms plugin stores the forms and their submissions. The theme draws each form itself from its definition in the admin, so labels, required fields and the button text stay editable there. Messages are in Dutch and Turnstile guards every submission.

### Native plugins

Four plugins in `src/plugins/` extend EmDash through its plugin API:

| Plugin | Hooks into | What it adds |
| --- | --- | --- |
| `benefit-gym-dashboard` | Admin widgets plus an admin page | Dashboard cards for frequent tasks, submissions, drafts and every page. A findability page edits the title, description and share image of each page, with previews for Google, WhatsApp and AI search. Both use the styles of the admin, so they read as part of EmDash |
| `benefit-gym-zoekmachines` | `page:metadata`, `content:afterPublish` and `content:afterUnpublish` | Structured data for the gym and each class, plus an IndexNow ping when a page changes |
| `benefit-gym-paneel` | `content:beforeSave` plus `content:beforePublish` | Checks that keep the content model consistent, such as one entry for a single page collection |
| `benefit-gym-formuliermail` | `email:beforeSend` | Form mail in Dutch |

### Search engines and AI

EmDash supplies the sitemap, robots.txt and Open Graph tags. On top of that the site builds `llms.txt` from the content and the menu. The Worker returns any page as markdown when a request asks for `text/markdown`, with front matter and the structured data included.

### The Worker and the cache

The Worker entry wraps the one from EmDash. It serves the markdown, lets browsers keep media for an hour and keeps a failed render out of the edge cache. Every public route has a cache rule with tags, so a publish purges the pages that read what changed.

### The content security policy

Astro sends a policy with every public page: scripts run from the site itself, by hash or from the three hosts the site loads one from. Astro writes that header before a page has rendered, so `src/buiten.ts` runs as the outer middleware of EmDash and adds the inline scripts a component reports during the render. EmDash reports the hashes of its toolbar to Astro itself, so a signed-in editor gets the same policy as a visitor. The admin keeps the policy of EmDash.

## Where things are

| Path | Role |
| --- | --- |
| `astro.config.mjs` | EmDash, plugins, cache rules and the policy |
| `cloudflare.config.ts` | Worker, bindings and domain |
| `seed/seed.json` | The content model, without content |
| `src/components/` | The theme: sections, fields and the parts built in code |
| `src/layout/` | Generated per page: place, size and style of every field |
| `src/styles/` | Page scale and styles, with the generated text styles in `tekst.css` |
| `src/scripts/` | Browser scripts, one per interactive part |
| `src/plugins/` | The native plugins and their admin screens |
| `src/pages/` | Routes, including `llms.txt` |
| `src/worker.ts` | The Worker entry |
| `src/buiten.ts` | The outer middleware, which finishes the policy of a page |

File names and identifiers are Dutch, like the site. Comments are English.

## Local development

```bash
pnpm install
pnpm emdash secrets generate --write=.env
pnpm dev
```

The site runs at http://localhost:4321 and loads the model into a local database on the first request. `/_emdash/api/setup/dev-bypass?content=0` creates a local admin and `/_emdash/api/auth/dev-bypass` signs you in. Fonts and artwork come from `STATIC_URL`: set it in `.dev.vars` to a local server for `fonts/` and `tekeningen/<slug>/`, with a CORS header for the fonts.

The local database, media and cache live in `.cloudflare/state`. `pnpm build` writes the Worker to `.cloudflare/output` and `pnpm preview` serves that build locally, with fonts and artwork from the production host. `pnpm typecheck` runs `astro check`. `pnpm format` runs Prettier.

## Deploying

A merge to `main` deploys through Workers Builds. Every pull request first runs the type check, the Prettier check and the build in `.github/workflows/check.yml`. The branch rules on `main` wait for that job. Workers Builds runs `pnpm run build`, then `pnpm exec cf deploy --prebuilt`. By hand: `pnpm exec cf auth login`, then `pnpm run deploy`. A deploy keeps the secrets the Worker already has. The encryption key is a secret, set with `pnpm wrangler secret put EMDASH_ENCRYPTION_KEY --name benefitgym`. `INDEXNOW_KEY`, 32 hex characters, is set the same way and turns on IndexNow on the production host. A deploy stops while the Worker lacks it. A release that brings database migrations answers 503 until `emdash migrate` has run.
