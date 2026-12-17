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
npm run db:seed:dev     # the seed, plus sample rows: answered quiz posts in RULES_CHAT_ID (they stand in for the import), past trainings' posts in TEAM_CHAT_ID
npx prisma studio --url "file://$PWD/data/dot.db"   # browse the local database (Studio needs file:// and an absolute path)
```

The other scripts are in `package.json`. CI runs `verify`, `test:coverage`, `build`, `smoke` and
`docker build`. Engineering rules: [`ADR.md`](../ADR.md), summed up in [`CLAUDE.md`](../CLAUDE.md).
Layout: [Architecture](architecture.md).

## Admin panel

The panel lives in the `admin/` workspace (Vite, React, TanStack Router and Query, Tailwind, shadcn/ui). It imports
nothing from `src/` but the API contract, as `#contract`. `npm run verify` and `npm run build` cover it too.

### Without Telegram: the demo

The quickest way to try the panel: no `.env`, no bot, no Telegram login.

```bash
npm install
npm run panel:demo
```

1. Open <http://dev.localtest.me:3015> (any name under `localtest.me` is this machine).
2. Click Log in with Telegram: instead of Telegram, a page where you pick who you are, one person per set of chats
   (team, trainer, admin, none), the owner, and a visitor with the guest link. Pick another one after Log out to see another role.
3. After a change, stop it (Ctrl+C) and run it again: it serves a build, without reload.

Its data is made up and lost at exit; what the bot would post in a chat is printed in the terminal instead. The fake
login is in `test/panelDemo.ts`, answers on this machine only and is never in the Docker image. Telegram commands need
the real bot.

### With the real bot

```bash
npm run dev                  # the bot, on port 3004: the panel's API and login
npm run dev -w admin         # the panel on Vite's port, /rpc and /auth proxied to the bot
npm test -w admin            # its Vitest tests
```

The login needs the panel variables in `.env` (see [configuration](configuration.md)), with the Vite address
in `PANEL_URL` and `<PANEL_URL>/auth/callback` in the bot's Allowed URLs at BotFather. Name this machine
`dot.localtest.me` there, not `localhost`: Telegram refuses `localhost` in a button, so a flag's link would fail.
A production build (`npm run build`) is served by the bot itself from `admin/dist`.

## Glossary

One word per concept, one concept per word, in code, logs and docs.

| Term | Meaning | Not |
|---|---|---|
| dot | The product: this bot | "Ultimate Frisbee Training Bot", `ultimate-frisbee-bot` |
| Training | One practice: start, location, season | "practice day", "training info" |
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
| Time plan | When each game of a tournament is played: a link, often known late | "schedule" (trainings) |
| Panel member | Whoever logged in to the panel, remembered with their Telegram username | |
| Deadline reminder | Tournament-chat post a week before an application deadline, while the status is "Not applied yet"; one per deadline, as a reply to the post about the tournament when there is one | "reminder" alone |
| Shared calendar | The Nextcloud calendar the bot writes trainings and tournaments to, for people to subscribe to; public, like a link card. The panel's Calendar page shows the same from the bot's own data | "training calendar" (the schedule) |
| Link card | What Telegram shows under a link to a tournament or a quiz question on the panel; public, so only what anyone may read | "preview" alone |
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
- On the panel, words a new player understands, never the bot's own: no "armed", "threshold", "LLM" or "MTProto" alone.
