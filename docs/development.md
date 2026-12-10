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
npm run db:sync         # write the fixture over the bank's questions, by hand only
npm run db:seed:dev     # the seed, plus sample rows: answered quiz posts in RULES_CHAT_ID (they stand in for the import), past trainings' posts in TEAM_CHAT_ID
npx prisma studio --url "file://$PWD/data/dot.db"   # browse the local database (Studio needs file:// and an absolute path)
```

The other scripts are in `package.json`. CI runs `verify`, `test:coverage`, `build`, `smoke` and
`docker build`. Engineering rules: [`ADR.md`](../ADR.md), summed up in [`CLAUDE.md`](../CLAUDE.md).
Layout: [Architecture](architecture.md).

## Glossary

One word per concept, one concept per word, in code, logs and docs.

| Term | Meaning | Not |
|---|---|---|
| dot | The product: this bot | "Ultimate Frisbee Training Bot", `ultimate-frisbee-bot` |
| Training | One practice: start, location, season | "practice day", "training info" |
| Training calendar | The seasons and their practices: which training is next, when it is announced, the schedule (`trainingCalendar`) | "season manager" |
| Announcement | Team-chat post 24h before; its 👍 count is the attendance | "poll", "scheduled message", "reminder", "team message" |
| Key request | Who brings the hall key | "key message" |
| Trainer request | Trainer-chat post asking who coaches | "trainer check message" |
| Attendance reminder | Reply to the announcement when below threshold | "reminder" alone |
| Cancellation notice | Trainer-chat post when still below threshold | "cancellation message" |
| Attendance check | The timed run that may send an attendance reminder or a cancellation notice, keyed by the post it sends | "reminder check", "cancellation check" |
| Quiz question / answer | Rules quiz. "Poll" only means a Telegram poll | "rule" in command names |
| Team / trainer / rules / admin chat | A `ChatTarget` (chat id + optional topic) | bare `chatId` |
| Use case | One action a feature performs, in its `application/` | "handler" (that is the inbound adapter's part) |
| Port | Interface in a feature's `ports.ts` for what it needs from outside, in domain types | "gateway", "client" |
| Adapter | Code in `src/adapters/` that talks to one technology: inbound calls use cases, outbound implements ports | "infrastructure", "infra" |
| Composition root | `app.ts`: plugs adapters into ports | "wiring", "bootstrap" |

## Voice

Every text the bot sends, LLM prompts included:

- Short: one idea per line, facts first, no filler.
- Friendly, like a teammate: plain English, never corporate, pushy or guilt-tripping.
- Glossary words, so a post, a command reply and an error say the same thing the same way.
