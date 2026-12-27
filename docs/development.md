# Development

Node 26, pinned in `mise.toml` (the `NODE_VERSION` of `Dockerfile`). Without mise activated in the shell, prefix
the commands below with `mise exec --`: an older Node fails tests and slows the suite to minutes.

```bash
npm install
npm run dev             # the bot from src/, restarts on change
npm run verify          # type-check, lint, knip, tests: before every push
npm run test:coverage   # tests with coverage thresholds
npm run format          # fix lint and formatting
npm run db:seed         # fill an empty quiz bank from its fixture (npm run dev does it too)
npm run db:seed:dev     # the seed, plus sample rows: answered quiz posts in RULES_CHAT_ID, past trainings' posts in TEAM_CHAT_ID
npx prisma studio --url "file://$PWD/data/dot.db"   # browse the local database (Studio needs file:// and an absolute path)
```

The other scripts are in `package.json`. CI runs `verify`, `test:coverage`, `build` and
`docker build`. Engineering rules: [`ADR.md`](../ADR.md), summed up in [`CLAUDE.md`](../CLAUDE.md).
Layout: [Architecture](architecture.md).

## Admin panel

The panel lives in the `admin/` workspace (Vite, React, TanStack Router and Query, Tailwind, shadcn/ui). It imports
nothing from `src/` but the API contract, as `#contract`. `npm run verify` and `npm run build` cover it too.

Two ways to run it on this machine:

| Script | For | Telegram | Needs |
|---|---|---|---|
| `npm run panel:mock-telegram` | the pages and each role, on made-up data | faked by the script | nothing |
| `npm run panel:real-telegram` | end to end: Telegram login, roles from the chats, the bot's posts | a test bot | a test bot's `.env`, once at BotFather |

`npm test -w admin` runs the panel's Vitest tests. A production build (`npm run build`) is served by the bot itself
from `admin/dist`.

### Adding to the panel

What to read first, and where each rule is. `npm run lint` checks what a tool can.

| Before you write | Read |
|---|---|
| any React | [Rules of React](https://react.dev/reference/rules), [DOT-015](../ADR.md#dot-015-panel-code): no effect, no memo, data by Router and Query |
| a route, a table | the skill that ships with our version: `node_modules/@tanstack/{router-core,react-router,react-table}/skills/` |
| a component | [DOT-022](../ADR.md#dot-022-one-thing-per-component-and-function-files-by-subject): one thing each, in one file with the parts it alone uses |
| a file | [DOT-021](../ADR.md#dot-021-panel-folders-one-per-feature): which folder, and what it may import |
| a test | [DOT-023](../ADR.md#dot-023-panel-tests-use-the-panel-as-people-do): act and look as a person does, with the helpers of `admin/src/test/render.tsx` |
| anything seen | [DOT-017](../ADR.md#dot-017-panel-ui-from-the-design-system) (components), [DOT-019](../ADR.md#dot-019-the-panel-looks-like-the-clubs-drawings) (look), [DOT-018](../ADR.md#dot-018-accessible-panel-wcag-22-level-aa) (accessibility), [Voice](#voice) |

**A page:**

1. What it reads or saves is a procedure of the API, with its permission: `src/adapters/api/` ([DOT-014](../ADR.md#dot-014-admin-panel-architecture)).
2. The route in `admin/src/routes/` loads the data, checks its search params, and puts the features' components in a `Page`.
3. The components, words and rules go in `admin/src/features/<feature>/`.
4. In the menu? Add it to `MENU` in `admin/src/app/menu.ts`.
5. Add its address to `PAGES` in `admin/src/test/accessibility.test.tsx`, and test what one does on it.

**A design system component:** look in [Storybook](https://storybook.dot.leojan.fr) first, it may exist. A new one goes in
the folder of `admin/src/components/ui/` that says what it is for (`actions/`, `layout/`, `forms/`, `display/`, `feedback/`), with its
stories, real cases of the panel: the tests render them all, use all that can be used in them and check their accessibility. If it knows
a page or a feature, it goes in `app/` or in that feature instead.

### Design system

The panel's controls and recurring pieces live in `admin/src/components/ui/`, each with its stories next to it
([DOT-017](../ADR.md)). Pages use them, never the browser's select, date or time inputs.

```bash
npm run storybook -w admin       # every component and its states, on http://localhost:6006
```

Each push to `main` that touches the panel publishes it to GitHub Pages (`.github/workflows/storybook.yml`):
<https://storybook.dot.leojan.fr>.

### Mock Telegram

```bash
npm run panel:mock-telegram      # builds the panel, then serves it: ready when it prints "Panel: http://dev.localhost:3015"
```

1. Open <http://dev.localhost:3015> (any name under `.localhost` is this machine), not `localhost`: the API answers
   that address only (`PANEL_URL`), and refuses the others with a 403.
2. Click Log in with Telegram: instead of Telegram, a page where you pick who you are, one person per set of chats
   (team, trainer, admin, none), the owner, and a visitor with the guest link. Pick another one after Log out to see another role.
3. After a change, stop it (Ctrl+C) and run it again: it serves a build, without reload.

No `.env`, and nothing reaches Telegram: the script answers every call itself, and prints in the terminal what the
bot would post in a chat. Its data is made up and lost at exit. The fake login is in `test/panelDemo.ts`, answers on
this machine only and is never in the Docker image.

### Real Telegram

```bash
npm run panel:real-telegram      # the bot (port 3004) and the panel on Vite over https (port 5173), both reloading on change
```

It is safe to run: the local `.env` holds only test things (a test bot, test chats, a test calendar), so nothing it posts
or writes reaches the team. Keep it so: never a production value in it.

Open <https://dot.localtest.me:5173> and log in with Telegram. The certificate is self-signed: the first time, the
browser warns, click through (Advanced, then Proceed). Stop both with Ctrl+C. Once, before:

- a `.env` at the repo root (a link to one kept elsewhere works) with a **test** bot's token, never the production
  one, which runs elsewhere with the same chats; the panel variables ([configuration](configuration.md)) but
  `PANEL_URL`, which the script sets;
- at BotFather, for that bot: `https://dot.localtest.me:5173/auth/callback` in the Allowed URLs and
  `https://dot.localtest.me` as trusted origin.

The login inside Telegram (the bot's Mini App) needs the panel on an https address the phone reaches: try it on the deployed panel.
Why `dot.localtest.me` (any name under `localtest.me` is this machine): Telegram refuses `localhost`. Why https: the
bot's cookies are Secure, which a browser keeps over https only. Leave `CALENDAR_*` out of that `.env`, or point it
at a test calendar: every 5 minutes, the bot rewrites the shared calendar's events from its local database.

## Glossary

One word per concept, one concept per word, in code, logs and docs.

| Term | Meaning | Not |
|---|---|---|
| dot | The product: this bot | "Ultimate Frisbee Training Bot", `ultimate-frisbee-bot` |
| Training | One practice: start, location, season | "practice day", "training info" |
| Training title | What a training is instead, like a test match ("Testspiel vs Disc Devils"): same slot and posts, named so; none for a training | "event", "kind" |
| Extra training | One a trainer added on a day without a weekly practice: its own time and place, the rest from its season | "one-off", "special training" |
| Training calendar | The seasons, their practices and the extra trainings: which training is next, when it is announced, the schedule (`trainingCalendar`) | "season manager" |
| Announcement | Team-chat post 24h before, or earlier from the panel; one per training; its 👍 count is the attendance | "poll", "scheduled message", "reminder", "team message" |
| Key request | Who brings the hall key | "key message" |
| Trainer request | Trainer-chat post asking who coaches | "trainer check message" |
| Attendance reminder | Reply to the announcement when below threshold | "reminder" alone |
| Cancellation notice | Trainer-chat post when still below threshold | "cancellation message" |
| Attendance check | The timed run that may send an attendance reminder or a cancellation notice, keyed by the post it sends | "reminder check", "cancellation check" |
| Quiz question / answer | Rules quiz. "Poll" only means a Telegram poll | "rule" in command names |
| Tournament | One the team may play, with its application; over two weekends, it is two | "event", "cup" |
| Application status | Where the team's application to a tournament stands, from "Not applied yet" to "Confirmed, we're going" | bare "status" in docs |
| Applicant | A panel member in charge of the team's application to a tournament, which has one or more; "In charge of applying" on the panel | "responsible", "coordinator" |
| Captain | A player who leads the team at a tournament, whatever their availability, but no pickup; usually one or two | "applicant" (who applies) |
| Time plan | When each game of a tournament is played: a link, often known late | "schedule" (trainings) |
| Panel member | Whoever logged in to the panel, remembered with their Telegram username | |
| Live post | The tournament's post in the tournament chat, with a button for each availability, rewritten at each change and pinned until the tournament is over; without the buttons, it is an announcement | "poll" (Telegram's own, which a bot cannot correct) |
| Deadline reminder | Tournament-chat post some days (Settings, 7 by default) before an application deadline, while the status is "Not applied yet"; one per deadline, as a reply to the post about the tournament when there is one | "reminder" alone |
| Shared calendar | The Nextcloud calendar the bot writes trainings and tournaments to, for people to subscribe to; public, like a link card. The panel's Calendar page shows the same from the bot's own data | "training calendar" (the schedule) |
| Link card | What Telegram shows under a link to a tournament, a tactic or a quiz question on the panel; public, so only what anyone may read | "preview" alone |
| Tactic | A way the team plays, in its library on the panel: offence or defence, indoor (5v5), outdoor (7v7) or both | "strategy", "play" |
| Tactic role | What one player does in a tactic, like the Mark or the Deep | bare "role" outside `tactic/` (what someone may do on the panel) |
| Availability | Whether someone can play a tournament: in, maybe or out | "attendance" (trainings) |
| Matching, FMP / MMP | Female-matching or male-matching player: whom someone plays against in mixed | "gender", "women", "men" |
| Pickup | A player from outside the panel, added to a tournament by name | "guest" |
| Flag | A player's complaint about a quiz question, with a reason | "report", "complaint" |
| Team / trainer / rules / tournament / admin chat | A `ChatTarget` (chat id + optional topic) | bare `chatId` |
| User / trainer / admin | The panel's roles: a member of the team, trainer or admin chat | "owner" as a role |
| Guest | Whoever opened the panel by the guest link: sees what a trainer sees, saves nothing, shown as "Visitor"; of who plays a tournament, only counts, and not who applies | "visitor" in code |
| Permission | What a role lets someone do on the panel (`reviewQuizChanges`); code checks these, not roles | |
| Owner | The person of `OWNER_TELEGRAM_ID`: an admin outside the chats too | |
| Use case | One action a feature performs, in its `application/` | "handler" (that is the inbound adapter's part) |
| Port | Interface in a feature's `ports.ts` for what it needs from outside, in domain types | "gateway", "client" |
| Adapter | Code in `src/adapters/` that talks to one technology: inbound calls use cases, outbound implements ports | "infrastructure", "infra" |
| Composition root | `app.ts`: plugs adapters into ports | "wiring", "bootstrap" |

## Voice

Every text the bot sends, LLM prompts included:

- Short: one idea per line, facts first, no filler.
- Friendly, like a teammate: plain English, never corporate, pushy or guilt-tripping.
- Glossary words, so a post, a command reply and an error say the same thing the same way.
- On the panel, words a new player understands, never the bot's own: no "armed", "threshold" or "LLM" alone.
