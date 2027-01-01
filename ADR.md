# dot — engineering guidelines

How code is designed and written in this repo. Each guideline holds for any code here,
existing or not yet written. Stack-wide rules (Docker, env forwarding, backups) live in the
stack ADRs (`raspberry-pi-config/ADR.md`) and are referenced, not copied.

A guideline is updated in place when its decision changes: the change says why, and git
history keeps the old version. A change that has to break a guideline updates this file in
the same change.

Each guideline ends with how it is enforced: lint, test, CI or review. Where a tool can
check it, a tool does.

---

## DOT-001: Module boundaries, hexagonal architecture

**Status:** Accepted. All code follows it since #176; every import rule below is a lint rule.

**Context:** without a rule, code lands wherever the last similar file was, and domain rules
leak into shared helpers. Grouping by feature alone still let features build on library types
and on each other: four feature files imported grammY's `Api`, the quiz history read the messages of
a chat library, the training announcer and the quiz service imported each other's types. Replacing
that chat history with SQLite storage would have touched feature code.

**Decision:** each feature (training, quiz, tournament, shared calendar) follows the [hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/) (ports and adapters): it is a
hexagon. A feature owns its types and its user-facing text.
- `domain/`: pure types and decisions (DOT-002).
- `application/`: use cases. They call the domain and reach the outside only through ports.
- `ports.ts`: the interfaces the feature needs from the outside, in domain types.

Everything that touches the outside world is an adapter in `src/adapters/`, one folder per
technology. Inbound adapters (commands, scheduler, HTTP) call use cases; outbound adapters
(Telegram, Ollama, the database, CalDAV) implement ports. `main.ts` is the entry point (environment, real
clients, process signals), and `seed.ts` the one that fills the database; `app.ts` is the composition root
that plugs adapters into ports. Only these import adapters. Features never import each other: what one needs from another comes
through a port (quiz gets the season mode through `NextTraining`). `shared/` knows no domain.

Import rules:
- `domain/` imports its own domain, `shared/` and `config/`.
- `application/` imports its own domain, its own ports, `shared/` and `config/`.
- Inbound adapters import use cases and ports; from `domain/` (and the quiz `data/`) only types.
- Only the entry points (`main.ts`, `seed.ts`) and `app.ts` import adapters; adapters never import them.
- No feature imports a library that talks to the outside (`grammy`, `ollama`, `node-cron`).
- Adapters never import each other.
- `domain/` and `application/` never read the clock: no `Date.now()`, no `new Date()` without
  arguments.
- The admin panel (`admin/`, DOT-014) imports from `src/` only the API contract module (zod only,
  no I/O), so its bundle pulls no bot code; nothing in `src/` imports `admin/`.

Recorded choices:
- Settings reach the core as the config module's types: validated once there (DOT-004), never
  copied into a domain type.
- No mapping objects between layers: domain types cross ports, library types stop at the
  adapter that parses them (DOT-004).
- No `Clock` port: time stays a parameter (DOT-002), read by the inbound adapter.
- One hexagon per feature, not global layers: code stays grouped by feature.
- Entry point and composition root stay separate files.
- Inbound adapters may call the domain objects `app.ts` hands them (training calendar
  queries: next training, schedule): a use case per query would be a pass-through with no second caller
  (DOT-008).
- A run spanning features stays in the inbound adapter that triggers it: the day-before run
  (announcement, then quiz) is composed by the scheduler, with its retry, and by `/send_to_all`,
  without. Features never import each other, and a module above them for one line is not worth it.
- An adapter declares the shape it needs from another one (the status command's dependency
  checks, the health server's LLM and database probes); `app.ts` passes the real one.

**Why:** a feature is read, changed, removed or tested in one place, without Telegram, Ollama
or cron, and a helper is reused without dragging a feature along. Replacing a technology
(the chat history by SQLite, #177) is a new adapter and no feature change. Tests already use hand-written
fakes: they become port fakes.

**Consequence:** a helper that needs a domain type belongs to that feature's domain.

**Enforced by:** lint (import restrictions between folders, banned libraries in features,
banned clock reads in the core), review.

---

## DOT-002: Pure core, thin I/O shell

**Status:** Accepted

**Context:** logic mixed with network calls, timers or the clock can only be tested by
faking the world.

**Decision:** a decision (what to do, what to say, whether something matches) is a pure
function of its inputs. Time is an input. Randomness is an input where a test needs to control
it (the quiz question picker takes `random`); elsewhere `Math.random` is fine (the opener and
topic a prompt asks for, the order of poll options). Code that talks to the outside (network,
timers, process) only fetches, calls the pure part, and sends.

**Why:** the pure part is tested directly, with no setup, and its result is reproducible.
Threading `random` through every layer for cosmetic variety no test looks at would be
churn for nothing (DOT-008).

**Enforced by:** lint for the clock (no reads in `domain/` and `application/`), review for the
rest (a decision that needs a fake to be tested breaks it).

---

## DOT-003: Explicit dependencies, one composition root

**Status:** Accepted

**Context:** a module that imports a global config or builds its own client hides what it
needs and cannot be tested with a fake.

**Decision:** collaborators and configuration arrive through parameters. Nothing reads
mutable global state or runtime configuration directly, reads the environment, or builds its
own client. Immutable constants are imported freely. The entry point builds everything and
wires it. A class only when it owns mutable state or a lifecycle (connect, start, stop);
holding injected collaborators alone is not a reason: a function taking them as parameters
is.

**Why:** what a unit needs is visible in its signature, and a test swaps any collaborator.

**Consequence:** the environment is read once, by the config module the entry point loads.

Team settings (seasons, a break, what the bot posts and when, retention, the shared calendar link) are edited at runtime
(#220): they reach the code as `Settings`, a getter read before each decision and never kept.
The database holds them; the bot loads them at start, storing built-in defaults on an empty
database, and serves them from memory: it is their only writer (DOT-014), and each write goes
through the store. They have no environment variable: one that only seeded an empty database
was ignored ever after, and misled whoever edited it. The panel, where they are set, is
required. Secrets, chat ids and infrastructure stay environment variables: chat ids are
identities, not tuning (roles come from them, the history is kept per chat), and the panel
cannot start without its own URL and credentials.

**Enforced by:** test (environment access restricted to the config module), review.

---

## DOT-004: Parse at the boundary, trust inside

**Status:** Accepted

**Context:** the same raw string parsed in several places drifts, and unescaped external
text breaks formatted output.

**Decision:** whatever comes from outside (environment, generated text, messages read back,
user input) is validated or escaped once, where it enters, and turned into typed values.
Inside, no string is parsed twice and nothing is re-checked defensively. A time is parsed
once into a value with an explicit time zone; nothing does arithmetic on wall-clock strings.

**Why:** one parser means one behavior and one place to fix it; types carry the guarantee
from there.

**Consequence:** a function receiving raw external text is a boundary and owns its parsing.

**Enforced by:** type check (typed values past the boundary), test (parsers), review.

---

## DOT-005: Failure policy

**Status:** Accepted

**Context:** a hung call stalls a job forever; an error swallowed deep inside looks like
success.

**Decision:** every external call is bounded in time. Inner code throws; only the outermost
boundary of a job (a scheduled tick, a timer, a command) catches, logs once with context,
and reports. A caller is never told "done" for something that failed. One job failing never
stops another. Losing a user-visible action is
also reported to an operator channel set in configuration, not only logged.

**Why:** a failure is seen exactly once, where its context is complete, and never hidden.

**Consequence:** inner code catches only to recover (retry, fallback) or to add context and
rethrow.

**Enforced by:** test (failing dependency → error reported, other jobs run), review.

---

## DOT-006: Nothing to lose on restart

**Status:** Accepted

**Context:** the process is redeployed at any time; state held only in memory disappears
with it.

**Decision:** the process holds no state it cannot rebuild from its source of truth, the SQLite
database (#177). It is required: a start that cannot migrate, seed or
open it stops. A
scheduled action is re-armed at startup and checks "already done?" before acting, so a
restart neither drops nor repeats it. What the bot sent is a row written right after the send: it never
reads a chat back to find its own posts.

**Why:** deploys become safe at any moment, and no wording, marker nor hidden id in a post has to
stay findable. Until #175 the bot logged in as a team member to read the chats back: a secret with full
access to a personal account, for what the database now holds.

**Consequence:** an in-memory cache is an optimisation, never the only copy.

**Enforced by:** test (restart before / after an action), review.

---

## DOT-007: Testing

**Status:** Accepted

**Context:** tests coupled to wording or internals break on every harmless change and stop
being trusted.

**Decision:** the runtime's built-in test runner, no mocking library; the admin panel (`admin/`)
runs Vitest with Testing Library, which render React components the built-in runner cannot. Test names are
sentences about behavior. Pure functions are tested directly; I/O through small hand-written
fakes passed as dependencies, except the database: its adapter is tested against a real
in-memory SQLite with the migrations applied, since a fake would check none of the queries. Tests
assert outcomes and invariants, not exact wording. A bug
fix ships with the test that failed before it.

**Why:** tests survive refactors and copy edits, and fail only when behavior breaks.

**Consequence:** code that needs patching internals to be tested is redesigned (DOT-003).

**Enforced by:** pre-push checks (type check, lint, tests), review.

---

## DOT-008: Simplicity

**Status:** Accepted

**Context:** unused options, wrappers and dependencies cost reading time and upgrades
forever.

**Decision:** the smallest change that fully solves the task. Before writing: does it need
to exist, is it already in the repo, in the standard library, in an installed dependency? No
abstraction without a second caller, no option nobody passes, no dependency for what a few
lines do. Validation, error handling and security are never what gets cut.

**Why:** less code is less to read, test and break.

**Consequence:** removing unused code is always a valid change. A port (DOT-001) is justified
by its test fake, the second implementation. Prisma is accepted for the database (#170): versioned
migrations and typed queries are more than a few lines, and SQLite through `better-sqlite3` keeps
it to one file on a volume.
`tsx` runs the TypeScript of `src/` in development, tests and production: no build of the bot, no alias rewriting.
It is a production dependency, accepted for imports without extension (DOT-020). The syntax stays what Node could strip
itself (no enum, no parameter property: `erasableSyntaxOnly`), so nothing else ties the code to it.

**Enforced by:** knip (unused files, exports, dependencies), review.

---

## DOT-009: Naming, comments and casts

**Status:** Accepted

**Context:** two words for one concept, or one word for two, makes code and logs ambiguous.

**Decision:** names come from the [project glossary](docs/development.md#glossary): one word per concept, one concept per
word. A constant carries its unit. A comment explains a non-obvious why, never what the code
does. No lint rule is disabled inline. A type cast is allowed only at a library boundary,
with the reason. Everything else is the linter's decision, not a discussion.

**Why:** a name means the same thing everywhere, and review time goes to design, not style.

**Consequence:** a new concept adds its word to the glossary first.

**Enforced by:** lint (inline config disabled, style), review (names, comments, casts).

---

## DOT-010: Change discipline

**Status:** Accepted

**Context:** a change that mixes restructuring with new behavior cannot be reviewed or
reverted safely.

**Decision:** a change either alters behavior or restructures code, never both. Changes are
small and independent, and merge only when the checks pass. A configuration variable changes
everywhere it is declared, in the same change (stack ADR-005).

**Why:** each change is reviewable on its own and revertable without collateral.

**Consequence:** a behavior change found during a restructuring becomes its own change.

**Enforced by:** pre-push checks (type check, lint, tests), review.

---

## DOT-011: Architecture diagram

**Status:** Accepted

**Context:** a diagram of the modules and their dependencies drifts as soon as the structure
changes, and a stale one misleads more than none.

**Decision:** the Mermaid diagram in `docs/architecture.md` shows the modules and the files
that carry each flow, the composition root and the external services. A change to the repo structure (a
module added, removed or renamed, a dependency between modules changed) updates the diagram in
the same change.

**Why:** a reader gets the architecture from one picture, and it stays true because the change
that breaks it fixes it.

**Consequence:** the diagram is regenerated with gitdiagram.com and pasted in; nothing generates it in CI.

**Enforced by:** review.

---

## DOT-012: Retention of training rows

**Status:** Accepted

**Context:** the training rows of the database (sent posts, the reactions to them with
Telegram user ids, the changes to single trainings with the name of who made each, the extra trainings) matter around their training, and the
reactions for a year more: the panel shows each player their own attendance. Neither SQLite nor
PostgreSQL expires rows by itself.

**Decision:** training rows are deleted once their training started more than
the retention (default 365 days, an admin setting on the panel) ago, by the training's start, not by when the row
was written. A weekly job deletes them (Monday 04:30, and once at startup for a run missed while
down), so a row lives up to a week past its retention; the cutoff is a pure function of `now`
and the retention. The default was 14 days until players could see their own attendance: a year is
how far back they look, and how long the Telegram user ids of their reactions are kept. The API only
ever reads those of whoever is logged in. A shorter retention is a setting, not a code change: the
panel then has no data for the older trainings. Rows tied to a row being
deleted go with it through a foreign key with `onDelete: Cascade`. Everything about the rules
quiz is kept without expiry: it is tied to no training, and the rotation needs its full history.
Except the flags on its questions: each holds a Telegram user id, so that a person counts once, and goes
when its question is edited, archived or unarchived, in the same transaction,
or when that person removes it, which the audit log leaves out. The panel never shows the id.
So is the attendance history (one row per training: 👍 count, players needed, outcome), which holds
counts only, no Telegram user id: a chart across seasons needs it, and it protects no one's data.
Tournaments are kept without expiry too, with who could play them: names, Telegram user ids, notes. It is
the one place where they are: the team wants the record of who played, as its sheet kept it. A player's
answer goes when the tournament is deleted. The audit log never holds it, only who was made captain, by the
id of their answer: no name, and nothing it leads to once the tournament is deleted. A pickup's name, it does hold.
So is whoever logged in to the panel (name, Telegram user id and username, as of their last login): they are
who can be put in charge of an application, and their username is how the team reaches them.
The API sends no Telegram id, and a guest no name (DOT-014).
The tactics are kept without expiry: they hold no personal data. Their uploaded pictures and videos are files next to the
database; the weekly job, whatever the purge setting, deletes those no tactic has shown for over a day.
With the purge off (the admin setting's default), the job is a dry run that only counts.

**Why:** less data is less to protect, and a rule in one place with time as an input is
testable. Rejected: SQLite triggers (the rule hides in SQL and uses the database clock),
deleting old rows inside each write (the rule ends up in every store).

**Consequence:** backups keep the rows the purge deleted, so they keep a short retention of their own.

**Enforced by:** test (cutoff, purge on and off, adapter), review.

---

## DOT-013: A pull request closes its issue

**Status:** Accepted

**Context:** an issue left open once its work is merged has to be closed by hand, and stays open
when nobody does; the board then shows done work as pending.

**Decision:** one pull request per issue, and its description starts with `Close #<issue>`
(`Close #1, close #2` for several). GitHub closes the issue when the pull request merges into
`main`. A pull request with no issue (a dependency bump) leaves the line out.

**Why:** the issue's state follows the merge, with nothing to remember.

**Consequence:** GitHub acts only on a merge into the default branch: a stacked pull request
closes its issue once it targets `main`, which it does when the one below it merges.

**Enforced by:** the pull request template, review.

---

## DOT-014: Admin panel architecture

**Status:** Accepted (epic #217)

**Context:** every change to a training or a season is a `.env` edit and a redeploy, and the
quiz bank is only edited by re-syncing its fixture. Admins need a web page for it. The bot owns
the timers and the Telegram sends: a cancelled training disarms its checks and posts a reply,
which nothing outside the bot process can do. SQLite takes one writer.

**Decision:**
- The API is an inbound adapter of the bot (`src/adapters/api/`), on its HTTP server (Hono,
  for the routes, cookies and static files): its procedures call the use cases the Telegram commands call. The contract is written once in zod
  with oRPC; the panel calls it through `@orpc/tanstack-query`, typed, with no generated code.
- The panel is required: the team settings are set there (DOT-003). It is a React single-page app in the `admin/` npm workspace (Vite, TanStack Router,
  Query, Table, Form, Tailwind, shadcn/ui), built to static files the bot serves on the same
  origin as the API: one container, one domain, no CORS.
- Sign-in is Log in with Telegram (OpenID Connect). Inside Telegram, whose login page cannot hand
  over to the app it runs in, the same button opens the page in the bot's Mini App, where the
  launch data Telegram signs with the bot token logs in (`/auth/telegram-app`, at most an hour old).
  Telegram Web shows a Mini App in a frame, where the browser drops the panel's cookies: only
  `web.telegram.org` may frame the panel (another site's hidden frame could trick a click), and
  there it shows only a link that opens it in a tab of its own, with the OpenID login. Roles come from the chats, checked with the
  Bot API at each call (cached 5 minutes): a member of the team chat is a user, of the trainer
  chat a trainer, of the admin chat an admin, and each role comes with those below it.
  `OWNER_TELEGRAM_ID` is an admin in none of them. Leaving a chat ends what it gave. A lookup
  Telegram cannot answer fails the call, it never lowers the role. Sessions live in the database
  (DOT-006).
- The pictures and videos of the tactics go through plain routes next to the API (`/files`, `src/adapters/api/files.ts`):
  oRPC would hold a whole video in memory, and a player asks for a video in parts. The same sessions and rules apply: a
  member uploads, a guest only looks, and only a cover is for anyone (link cards, below). The server names each file, takes only types that run no script, and at most 50 MB each.
  They are files on the database's volume, not rows, which would make every backup of the database as big as the videos.
- A guest signs in with nothing: a link with a secret key (`PANEL_GUEST_KEY`) shows the panel to
  people outside the chats, to review all of it. They see exactly what a trainer sees, names and
  edit actions included, and can try each action, but the API refuses to save: a procedure admits
  guests only when declared as one that reads (`readApiFor`). One exception: of who plays a
  tournament they get the counts, not the names nor the notes, nor who applies, which may be about someone's health
  and are kept without expiry (DOT-012). The browser keeps the key in a
  cookie, checked at each call: a new key ends every guest's access. A member's role always wins.
- One exception to signing in: the page of a tournament, a tactic or a quiz question carries a link card
  (`src/adapters/http/linkCards.ts`), because Telegram reads a link without a session. Whoever has
  or guesses the address reads it, so it holds only a tournament's name, dates, place, division,
  format and surface, a tactic's title, side, mode, summary and cover, or a question with its photo: no person, count, status, deadline, fee, note
  or group link, and no answer. Telegram keeps a card for a while, so nothing in it may change often.
  A tactic's summary and cover are there so that a link says what it is about; the form says anyone can see them. A cover is
  the one upload served without a login, for as long as a tactic has it: the description, goals, roles and other files stay behind it.
- The events the bot writes to the shared calendar (Nextcloud) are as public as a link card: whoever has the
  calendar's link reads them. They hold when and where, with the map link; a training's throwing start, what it is
  instead of a training (its title), or that it is cancelled and why, as the team was told; a tournament's division, format, surface, level, website and time plan, which its organisers
  publish, and the link to its panel page. Nothing else: no person, count, status, deadline, fee, note or group link. A tournament the team does not play is only taken out.
  A cancel reason and a training's title are the only notes: whoever changes the training types them for the whole team
  to read, so the form does not say again that they are public; a "Testspiel vs Disc Devils" saves a call, a person's
  name has no place in them.
  The panel and the database are the source: the calendar is written, never read for anything but the bot's own events.
- A tournament's live post, in the tournament chat, is a view of the database too: its buttons save an answer as the
  panel does, the latest one wins wherever it was given, and each change rewrites the post, pinned until the tournament is over. That chat is the team:
  it sees the names of who answered what, never their notes. Not a native Telegram poll: Telegram keeps its votes, a bot reads
  only those of its own polls and changes none, so the poll and the panel would disagree.
- Code asks what someone may do, never which role they have: `can(user, 'reviewQuizChanges')`.
  One table, `src/panel/application/permissions.ts`, says what each role adds to the one below.
- The API alone protects: every procedure is declared for a permission (`apiFor` in
  `src/adapters/api/procedures.ts`) and refuses anyone without it before reading their input. The
  panel gets its permissions from the API and asks them through `useCan` (`admin/src/lib/auth.ts`),
  only to hide what would be refused.

**Why:** a change made in the panel takes effect in the process that acts on it, through the
same use cases as the commands. One language and one repo: the contract types the panel at
compile time, and one PR changes both sides. The role lists are the chats the team already
keeps. A check in the panel runs in the visitor's browser, where they can change it. With roles
named in one table, changing what a role may do, or adding one, is one edit there.

Rejected: TanStack Start next to the bot (its server functions would only forward calls to the
bot); the bot moved into a Start server (dev reloads restart polling and crons, Vite bundles
Prisma and `better-sqlite3`, a panel deploy or crash restarts the bot, server rendering is
useless behind a login); OpenAPI with Orval (a spec and generated code between two TypeScript
apps of one repo); Kinde or Clerk (a vendor, and a second user list next to the admin chat).
Start reuses Router's route files, so a move later stays open.

**Consequence:** the bot's HTTP server is reachable from the internet through the panel's
domain; every route but `/health` and the panel's static files requires a session or the guest key. `/health` therefore
answers only `ok` or `down`: the details are in the admin chat (`/health`) and on an admin's overview.

**Enforced by:** lint (`admin/` imports only the contract from `src/`), a test of every procedure
against every role (a procedure left out does not compile), review.

---

## DOT-015: Panel code

**Status:** Accepted (epic #217)

**Context:** effects that copy props into state, fetch on mount or chain state updates are the
first source of React bugs, and hand-rolled caches, fetch hooks and form state duplicate what
the TanStack libraries and React 19 already do, as debt.

**Decision:**
- No `useEffect` unless it syncs with something outside React. Data comes through Router loaders
  and Query, server writes through mutations, derived values are computed in render, events are
  handled in their handlers.
- The TanStack libraries and React 19 (Compiler, Actions, `useOptimistic`, `use`) come before any
  hand-rolled cache, fetch hook, form state, table logic or memo: no `useMemo`, `useCallback` or
  `memo` while the Compiler handles them.
- Search params hold page state worth a link (filters, tabs, pages), typed by the route.
- What is not written here follows the established docs, not a guide of our own: the [Rules of React](https://react.dev/reference/rules)
  and react.dev; for TanStack Router and Table, the skills their packages ship (`node_modules/@tanstack/*/skills/`), which match
  the version we run; [bulletproof-react](https://github.com/alan2207/bulletproof-react) for structure (DOT-021).

**Why:** fewer moving parts and fewer lines, behavior that libraries already test, and code a
newcomer recognises from the libraries' docs. Rejected: Vercel's React skills (half on Next.js and servers, and memo by hand,
which the Compiler does); a skill of our own (a copy of these docs, to keep up to date).

**Consequence:** a case these rules do not fit is discussed in its PR and recorded here, never
silenced with `eslint-disable` (DOT-009).

**Enforced by:** lint (`eslint-plugin-react-you-might-not-need-an-effect`,
`eslint-plugin-react-hooks` with the Compiler rules, `@eslint-react/eslint-plugin` for keys, React 19's APIs, leaks and raw HTML,
`@tanstack/eslint-plugin-query`, `@tanstack/eslint-plugin-router`; a warning fails too), review.

---

## DOT-016: Versions are released in a pull request of their own

**Status:** Accepted

**Context:** the version stayed at 1.3.0 for more than 200 commits, the admin panel included, so `/status`
said nothing about what was running. The bump was a commit pushed to `main` after the merge: easy to
forget, and refused since `main` only takes pull requests. Then each user-visible pull request bumped
the version itself: two open at once conflicted on it, and the second one merged had to bump again from
`main`.

**Decision:** feature pull requests leave the version alone. When `main` holds user-visible changes
worth a version, a release pull request runs `npm run release -- patch|minor|major`, from the highest
change since the last tag:
- `patch`: a fix, a wording, a look;
- `minor`: something new to use;
- `major`: people have to relearn something, or the deployment needs a hand (a setting renamed, data
  to move).

Refactors, tests, docs, CI and dependency updates alone make no release. Once merged, `main` is tagged
`vX.Y.Z`.

**Why:** one bump per release, never a conflict between open pull requests. Rejected: a bump in each
pull request (the conflicts above), a bump on every merge (the number no longer says whether something
changed), and a release tool reading commit messages (a dependency and a convention to keep, for one
line).

**Consequence:** between releases, `main` runs changes the version does not name yet.

**Enforced by:** review.

---

## DOT-017: Panel UI from the design system

**Status:** Accepted

**Context:** each page styled its own fields, cards and messages: the same input classes copied in five
files, a red alert written six ways, a date picker of our own in the settings but the browser's in the
tournament form. The browser's select, date and time pickers are drawn by the system: their lists and
calendars ignore the panel's colours and font, and look different on every phone.

**Decision:**
- The panel's controls and recurring pieces come from its design system, `admin/src/components/ui/`
  (shadcn/ui style, Tailwind, the tokens of `index.css`): button, select, date and time pickers,
  checkbox and radio, input, card, field group, pill, alert, speech, the form's fields, filters, table, chart. A page composes them, never restyles them, and
  never uses a native `<select>` nor a date or time input.
- A piece needed twice, or a control the design system lacks, is added there first, then used.
- It belongs there if it is part of the panel's look or behaviour on any page, even used once: a control, a layout, a way to
  show or say something. It stays out if it knows the panel's pages, a feature's words or rules: in its feature, or in `app/`.
- Its folders say what a piece is for: `actions/` to press, `layout/` to arrange, `forms/` to fill in, `display/` to show,
  `feedback/` to tell. Storybook has the same groups.
- Every page is a `Page`: a link back if it was opened from a list, its title, its actions, then content
  over the full width; a form is in two columns on a wide screen, never a narrow one beside an empty half.
- What can be pressed looks it before the mouse is on it: a button has a background or a border, a link
  its underline. Bare (`ghost`) only where the place says it: a day of a calendar, a table's header, the menu.
- One title per place: `Page` for the page, `SectionTitle` on the ground, `CardTitle` in a card. Words that
  lead somewhere take the `link` class. What is known of something is `Facts`; a list's filters are `Filters`.
- Every chart is a `Chart`, with its `Legend`, `ChartTooltip` and axes: as wide as its card, no empty strip beside it.
- What a button opens in place is a `Panel`, below it; the button stays. A yes or no is a `Confirm`. Views of a page are `Tabs`.
- Every table is a `DataTable`: on a phone its rows become a list, sorted with a select. An empty list says so
  in a `Speech`.
- Each component has its stories next to it (`button.stories.tsx`), shown by Storybook
  (`npm run storybook -w admin`). What pages or several files import of a big one is in a folder of its own (`display/table/`, `forms/fields/`), shown by its stories.
- A story is a case of the panel, to check a change on: its words, its surface (a card, by `onPaper`, or the green), only
  variants and states that a page has. All in it answers: a pick shows, a question closes, a link opens in the story's router
  (`inRouter`), as a bare `<a href="#…">` leaves Storybook; days come from `nextMonth`, as a written one ends up past.
- Popups (lists, calendars) come from Radix and react-day-picker, for the keyboard and screen readers;
  a native input that CSS fully reaches (text, number, checkbox, radio) keeps its element and takes our look.

**Why:** one look on every page and device, changed in one place; a newcomer sees the pieces in
Storybook before reading a page. Rejected: native widgets restyled with CSS (their popups cannot be), a
component library's own theme (a second look to bend to ours), a page of the panel showing the
components (no isolation, no states to switch, in the production bundle).

**Consequence:** Storybook and Radix Select are dev dependencies of the panel; a page that needs a piece
the design system lacks adds it there first.

**Enforced by:** lint (no `input`, `select` nor `textarea` element outside `components/ui/`), test (each
component has stories, each story renders, all that can be used in it answers), review.

---

## DOT-018: Accessible panel, WCAG 2.2 level AA

**Status:** Accepted

**Context:** the team opens the panel on phones, outside, some with a keyboard or a screen reader. Field
borders and focus rings were too pale to see, pages had no title, an "Add" button was plain text until
hovered, and nothing checked any of it.

**Decision:** the panel follows WCAG 2.2 AA. In practice:
- **Seen:** text at least 4.5:1 on its background; what tells a control, its state or its focus at least
  3:1. Colours come from the tokens of `index.css`: `control` around fields and buttons, `border` only to
  part things.
- **Seen without hovering:** see DOT-017. A tooltip or a `title` only repeats what is said elsewhere.
- **Not by colour alone:** a status also has its words or an icon with a name.
- **Named:** every control has a label, an icon button its action, a picture its `alt` (empty if it only
  decorates). A page has one `h1`, also the browser tab's title, and headings in order.
- **Keyboard:** everything works without a mouse. The focus outline is set once in `index.css`; a component
  never removes it without showing the focus another way. The first link skips the menu. What a button
  opens takes the focus, and gives it back when it closes (`Panel`).
- **Said:** a refused field is `aria-invalid`, its reason an `Alert`; what came of an action is a `status` or
  an `alert`.
- **Big enough:** at least 24 by 24 px to press, 40 px for buttons and fields.
- **Calm:** movement only under `motion-safe`.
- The browser's own element first, then Radix; never a `div` that is clicked, but in the scene, which is
  decoration and hidden from screen readers.

**Why:** AA is what the law asks of public services and what most teams aim for; AAA would rule out the
team's colours. Rejected: `eslint-plugin-jsx-a11y` (it does not support our ESLint; its fork `jsx-a11y-x`, which does, found
only false alarms: the scene, tooltips that take the focus, labels around our own checkbox. axe checks the result).

**Consequence:** axe-core is a dev dependency of the panel. Known gaps: a tooltip cannot be closed with
Escape (1.4.13); the kite and the dog's disc only stop with the device's reduced motion setting (2.2.2).

**Enforced by:** test (axe on every page and every story, contrast of the tokens, focus of a panel),
review with a keyboard for the rest: axe finds only part of the problems.

---

## DOT-019: The panel looks like the club's drawings

**Status:** Accepted

**Context:** the panel had the team's green, but the rest (a cream sheet, grey cards in it, the Inter
typeface) could have been any admin panel. The club has a look of its own: hand-drawn dogs, in thick black
ink, on its jerseys and its disc.

**Decision:** the panel is those drawings on the jersey.
- **Two places to write:** the `ground`, jersey green with white text, and the `paper` of a shape, cream with
  ink text. These two utilities of `index.css` set the text colours; a component never picks white or black itself.
- **Shapes** lie straight on the ground: cream, a 2 px ink outline, slightly uneven corners, no shadow but
  under popups. Never a sheet around the page, nor a card in a card: parts of a card are parted by a line.
  The one box in a card is a `TabbedSection`, whose tabs show what they change.
- **White** (`field`) is for what is pressed or typed in, and the dogs, so that it lifts off the cream.
- **Tram yellow** is the main action, at most one per form or page header, and where you are in the menu.
  Other buttons are white with an ink outline, those that delete with a red one. A button has a thick lower
  edge, as on a key, which a field never has: both are white and outlined. A status is a pill,
  ink text on a filled colour: beige, yellow (someone waits), green (good) or red (bad), the same everywhere.
  Without an outline it is only read; with one and an arrow it is a `Select` that changes it.
- **Buttons in a table's rows** are icons, each with its name as a tooltip (`ActionIcon`): they repeat on every
  row, so they take little space. Elsewhere a button says its action in words, also the one that confirms it
  (Delete, never Confirm). What is as usual is plain text, a pill is for the rest.
- **A form refused** keeps its button on: pressed, it shows what is wrong in our words and takes the focus there.
- **Two typefaces:** Ubuntu Sans, the one on the disc, for everything to read or press; the handwriting
  (`font-ink`) only for titles on the ground and what the dog says large.
- **The dog speaks** (`Speech`) for the one thing a page is opened for, and when there is nothing to show.
  One dog per page, besides the scene.
- **Players in** are `Discs`, one per player needed, yellow as the trainings with too few in the attendance chart.
  Once there are enough they go, the words say it: what is drawn is what is still missing. Rejected: the club's Dackel stretching to
  the disc, which nobody reads as progress, and has no room to stretch on a phone.
- **The scene** (dog, flowers, kite, water tower) closes each page, under its content; only the tram crosses the window.

**Why:** what the team already wears needs no explaining, and few, strict roles for each colour keep it
readable. Rejected: a handwritten typeface everywhere (hard to read small), a dark mode (the ground
already is dark).

**Consequence:** both typefaces are served with the panel. A new colour is a token with its role in `index.css`.

**Enforced by:** test (contrast of the tokens on ground and paper), review for the rest.

---

## DOT-020: Imports have no extension

**Status:** Accepted

**Context:** Node alone resolves a relative import only with its extension: `./files` fails, `./files.ts` works.
The panel, built by Vite, needs none.

**Decision:** no import of our own files has an extension. Relative in the same folder or below (`./files`), the `#` alias
of `src/` across folders (`#adapters/api/files`). A folder stands for its `index.ts`: `./config`, or `#quiz/data`, which has its own
line in the `imports` of `package.json`. `tsx` completes the relative ones: every command that runs our TypeScript goes through it
(`tsx src/main.ts`; in the image `node --import tsx`, so that the bot itself gets the stop signal).

**Why:** a short path says the file is next door, an alias that it is not, and both are written the same way.
Rejected: `.ts` on relative imports only (`./files.ts` next to `#adapters/api/quiz` reads as if the second were no TypeScript
file) or on all of them (noise, and unlike the panel); an alias for siblings too (long paths within a folder); a resolver
of our own, loaded by `node.config.json` (a workaround to maintain, on a Node API not yet stable, where `tsx` is the common tool).

**Consequence:** plain `node src/main.ts` stops at once, on the first relative import. `tsx` brings esbuild, a native
binary, into the image. The generated Prisma client keeps its `.ts` imports.

**Enforced by:** lint (extensions and `../` refused), type check, the tests, which run through `tsx`.

---

## DOT-021: Panel folders, one per feature

**Status:** Accepted

**Context:** the panel's code was sorted by kind: a page's parts were in its route file, in `components/` or in a folder
of it, its words in one `format.ts` for all pages. A change to one page went through all of these, and nothing said what may
import what.

**Decision:** the folders of [bulletproof-react](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md),
as few as we need. Imports go one way, each folder only from those above it:
- `lib/`: the API client, who is signed in, dates, errors. No component.
- `components/ui/`: the design system (DOT-017).
- `features/<feature>/`: all of one subject (tournaments, tactics, quiz...): its components, words and rules. A feature
  never imports another.
- `app/`: what is around every page: router, menu, scene, errors. It knows no feature.
- `routes/`: the pages by address, in the files TanStack Router asks for. The one place that puts features together, as
  the overview does.

A file is imported by its own path, never through an `index.ts` that lists a feature's.

**Why:** what changes together is in one folder, and a feature can be read, changed or removed alone. Rejected: Feature-Sliced
Design (seven layers to learn, for a panel of ten pages); pages in their feature (the overview and the calendar have several);
`api/`, `hooks/`, `types/` folders in each feature (a folder per file or two); index files (Vite loads all they list).

**Consequence:** what two features need moves up: to the design system if it is seen, to `lib/` if not.

**Enforced by:** lint (`import-x/no-restricted-paths`), review.

## DOT-022: One thing per component and function, files by subject

**Status:** Accepted

**Context:** pages of 170 lines held their queries, rules, form, dialogs and markup in one component; the same blocks were
copied from one page to the next, and drifted. A first version of this guideline also held every file to 100 lines: parts that
only one component uses went to files of their own, and reading one card meant opening four.

**Decision:** split components and functions as in [Thinking in React](https://react.dev/learn/thinking-in-react): each does one
thing, named by it. Then keep in one file what belongs together, as [React's docs](https://react.dev/learn/your-first-component#nesting-and-organizing-components) do.
- A component's file also holds the parts that it alone uses, each a function of its own at the top level, never defined inside another.
- A part gets its own file once a second file uses it, or when its file is hard to scan and the part is a subject of its own (a dialog, a chart).
- A route loads its data and puts features together; markup, filters and tables are the feature's.
- Rules on a feature's data (is it past, may the team apply) are pure functions in a `.ts` file named after it (`tournament.ts`),
  words in `labels.ts`.
- A big form is one `useAppForm`, its groups of fields each a component by `withForm`.
- What is written a second time in another feature goes to `components/ui/` or `lib/`; markup that only looks alike stays apart.

**Why:** a short component is read whole, changed without side effects and tested alone; its parts next to it are read without
jumping between files. Rejected: a file per component (the reader puts the pieces back together); a hook or a container per
component (indirection for one caller); splitting by size alone (parts nobody can name).

**Consequence:** a function over the limit is split where a part has a name of its own, most often in the same file. The limits
are ESLint's defaults, 50 lines a function and 300 a file, but 80 in a `.tsx`, where markup takes lines without adding logic.
They only stop what has become several subjects: they are no size to aim for.

**Enforced by:** lint (`max-lines-per-function` 50, 80 in `.tsx`, `max-lines` 300, tests and stories aside; `sonarjs/cognitive-complexity` 15;
`@eslint-react/no-nested-component-definitions`), review.

---

## DOT-023: Panel tests use the panel as people do

**Status:** Accepted

**Context:** the panel's tests fired single DOM events by hand, 240 times, and looked for elements by class or by their place in
the tree. An event fired by hand reaches what nobody can press or pick: one test sent a PDF through a file button that offers
pictures only, others moved the focus themselves. A class or a parent changes with the look, and the test fails for nothing.

**Decision:** [Testing Library's principles](https://testing-library.com/docs/guiding-principles): the more a test resembles the
use, the more it proves. DOT-007 holds too.

| Not | But |
|---|---|
| `fireEvent.click`, `change`, `keyDown` | `await userEvent.click`, `upload`, `hover`; `keyboard`, which goes to what has the focus |
| `element.focus()` before a click | nothing: the click moves the focus, and that is part of the test |
| `container.querySelector`, `closest`, `parentElement` | `getByRole` with its name, then `getByLabelText`, then `getByText`; a part of the page by `within` |
| typing, a select or a date by hand | `enter`, `pick`, `pickDay`, `dayButton` of `admin/src/test/render.tsx` |
| the queries that `render` returns | `screen` |

- What no role finds is often what a screen reader does not find either: look at the component first (DOT-018).
- The scene and the charts are drawings, hidden from screen readers: their tests alone (named in `eslint.config.js`) look by selector.
- `fireEvent(element, new Event(...))` only for what jsdom never does by itself: the end of an animation, a scroll, a key in a video.

**Why:** a test passes when a person could do it, and survives a change of look or markup. Rejected: tests in a real browser
(minutes and a browser on CI, for what jsdom already shows of these pages); `userEvent.setup()` in each test (only needed to
hold a key from one action to the next).

**Consequence:** `@testing-library/user-event` is a dev dependency of the panel; every action is awaited.

**Enforced by:** lint (`eslint-plugin-testing-library`, with `prefer-user-event`), review.
