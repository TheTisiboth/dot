# dot — Telegram bot for Ultimate Frisbee trainings

Rules only; the why lives in [`ADR.md`](ADR.md). Glossary: [`docs/development.md#glossary`](docs/development.md#glossary). Layout: [`docs/architecture.md`](docs/architecture.md)

## Commands

- Node 26 (`mise.toml`): without mise activated in the shell, prefix every command with `mise exec --` (`mise exec -- npm run verify`); an older Node fails ~30 tests and slows the suite to minutes
- Before every push: `npm run verify` (type-check, lint + format, knip, tests); CI also runs coverage (`npm run test:coverage`), build and `docker build`
- `npm run dev` runs the bot locally; `npm run build` builds the panel; `tsx` runs `src/`, no build of the bot; TypeScript syntax Node could strip only (no enum, no parameter property)
- `npm run panel:real-telegram` runs the bot and the panel with real Telegram. Safe to run without asking: the local `.env` holds only test things (test bot, test chats, test calendar), nothing the team sees; whatever it posts or writes there is fine
- Two bots, each an admin of its own chats: the test bot in the test ones, the production bot in the production ones. As an admin a bot gets reactions, and any other right (pinning) once switched on for that bot, see `docs/setup.md`

## Guidelines ([`ADR.md`](ADR.md))

- DOT-001 Hexagonal architecture (ports and adapters), one hexagon per feature: `domain/` pure, `application/` use cases, `ports.ts` in domain types; `shared/` knows no domain; I/O in `src/adapters/` (inbound call use cases and take only types from `domain/`, outbound implement ports, never import each other); only entry points (`main.ts`, `seed.ts`) and `app.ts` import adapters; features never import each other nor `grammy`/`ollama`/`node-cron`; no clock reads in `domain/`/`application/`
- DOT-002 Decisions are pure functions; time is an input, randomness only where a test controls it (`Math.random` OK otherwise); I/O only fetches, calls, sends
- DOT-003 Dependencies and config come through parameters; no mutable globals, no env reads, no self-built clients; constants OK; class only for state/lifecycle
- DOT-004 Validate/escape external input once at the boundary into typed values; times parsed once with explicit zone; trust inside
- DOT-005 External calls time-bounded; inner code throws, job boundary catches, logs once, reports; lost user-visible action → operator channel
- DOT-006 No state that a restart loses; re-arm at startup, check "already done?" in the database; never read a chat back
- DOT-007 Built-in test runner, hand-written fakes, behavior-sentence names, no exact wording; bug fix ships its test
- DOT-008 Smallest complete change; no abstraction without a second caller, no unused option, no dependency for a few lines; a port's test fake is its second implementation
- DOT-009 Glossary names; constants carry units; why-comments only; never `eslint-disable`; casts only at library boundaries
- DOT-010 Behavior change or restructure, never both; small changes, merged when checks pass
- DOT-011 Structure change (module added, removed, renamed, dependency changed) updates the diagrams in `docs/architecture.md` in the same PR
- DOT-012 Training rows deleted the retention (admin setting, default 365 days: players see their own attendance over a year) after their training, by a weekly job (dry run while the purge setting is off); quiz and attendance rows (counts only) kept, tactics too, their uploads deleted once unused; tournaments too, with their players' names and Telegram ids, and panel members (name, Telegram id, username) who can apply to them (the one exception); but a question's flags (Telegram user ids) go when it changes or their maker removes them; tied rows cascade
- DOT-013 PR description starts with `Close #<issue>`, so merging into `main` closes it (`.github/PULL_REQUEST_TEMPLATE.md`)
- DOT-014 Admin panel: API is an inbound adapter of the bot (oRPC, contract in zod); panel is a TanStack Router SPA in `admin/`, served by the bot on the same origin; Log in with Telegram (inside Telegram: the bot's Mini App), roles from the chats: user = team chat, trainer = trainer chat, admin = admin chat or `OWNER_TELEGRAM_ID`; guest = secret link (`PANEL_GUEST_KEY`), sees what a trainer sees, edit actions included, but no names of tournament players or applicants, saves nothing (`readApiFor` admits guests, `apiFor` refuses them); code asks `can(user, permission)` (panel: `useCan`), never the role, the role → permission table is `src/panel/application/permissions.ts`; every procedure is declared for a permission, the API alone protects, the panel only hides; link cards (`linkCards.ts`) and shared calendar events (`trainingEvent`, `tournamentEvent`) are public: never a person, count, status, fee, note or quiz answer in one, but a training's title and cancel reason, nor a tactic beyond its title, side, mode, summary and cover (the one upload served without a login); `admin/` imports only the contract from `src/`
- DOT-015 Panel code: no `useEffect` unless syncing with outside React; Router loaders, Query, mutations, Form, Table, React 19 and the Compiler before any hand-rolled cache, fetch hook, form state or memo; page state worth a link in search params; before Router or Table code, read the matching skill in `node_modules/@tanstack/{router-core,react-router,react-table}/skills/`, for React itself react.dev; panel tests on Vitest
- DOT-016 Feature PRs never bump the version; a release PR of its own runs `npm run release -- patch|minor|major` (fix or look | something new | relearn or manual deployment step), highest change since last tag; refactor, tests, docs, CI, dependencies alone make no release; tag `vX.Y.Z` on `main` after the merge
- DOT-017 Panel UI from the design system `admin/src/components/ui/`: pages compose its components, never restyle them, never a native select, date or time input; a missing piece is added there first; every page is a `Page` (title, actions, full width, forms in two columns), what can be pressed looks it without hovering; each component has stories (Storybook), Vitest renders them all
- DOT-018 Panel follows WCAG 2.2 AA: text 4.5:1, controls and focus 3:1 (tokens `control`, `ring`), never by colour or hover alone, every control named, one `h1` per page, all by keyboard, what opens takes the focus and gives it back; a new page goes in `PAGES` of `admin/src/test/accessibility.test.tsx` (axe)
- DOT-019 Panel look: the club's drawings on its jersey. Green `ground` (white text), cream `paper` shapes with an ink outline straight on it, no card in a card; white = fields and buttons, a button told from a field by its thick lower edge; tram yellow = the main action and where you are, statuses are filled pills (`STATUS_FILLS`), outlined only when a select changes them; buttons in table rows are icons with a tooltip (`ActionIcon`), the others say what they do in words, the confirming one too; a form refused leads to its first error, never a dead button; Ubuntu Sans, handwriting (`font-ink`) only for titles and what the dog says; `Speech` for a page's one main thing and for empty lists
- DOT-020 No import has an extension: `./time` in the same folder or below, `#shared/time` across folders, a folder stands for its index (`./config`; as an alias, `#quiz/data`, it has its own line in `package.json` `imports`); `tsx` completes the relative ones: run our TypeScript with `tsx <file>` (`npx tsx <file>`)
- DOT-021 Panel folders, imports only from those before: `lib/` (API client, auth, dates, errors), `components/ui/`, `features/<feature>/` (its components, labels, rules; never another feature), `app/` (router, menu, scene, errors), `routes/` (pages, the one place that puts features together); no index files; what two features need goes up to `components/ui/` or `lib/`
- DOT-022 Panel: one thing per component and function (lint: 50 lines a function, 80 in `.tsx`); a file holds a component with the parts it alone uses, at the top level; a part moves out once a second file uses it or it is a subject of its own (lint: 300 lines a file, no size to aim for); routes load and put together, a feature's rules in a pure `.ts` named after it, its words in `labels.ts`, a big form's groups by `withForm`; written twice across features → `components/ui/` or `lib/`
- DOT-023 Panel tests use the panel as people do (Testing Library): `await userEvent.…`, never `fireEvent.click/change/keyDown`; find by role and name, label, then text, never by class or parent (scene and charts aside); `enter`, `pick`, `pickDay` of `admin/src/test/render.tsx`; no role finds it → fix the component first

Breaking a guideline means changing `ADR.md` in the same PR, with the reason.

## Rules

- Env var: change the zod schema in `src/config/env.ts`, the `environment:` list of `docker-compose.yml` and `.env.example` in the same change. Otherwise it never reaches the container (ADR-005)
- Secrets stay in `.env`, never committed
- Tests assert invariants and flows (👍 present, markers, numbers, who gets what when), not exact wording
- New dependency: `mise exec -- npm i`, then read the `package-lock.json` diff: the same package nested many times means that ours is too old, bump it in the same change
- One PR per issue, branched off `main`
