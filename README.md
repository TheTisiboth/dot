# dot 🥏

![Status](https://status.leojan.fr/api/badge/3/status) ![Uptime](https://status.leojan.fr/api/badge/3/uptime/24)

[Monitoring status page](https://status.leojan.fr/status/bot)

A TypeScript Telegram bot for Ultimate Frisbee trainings: it announces each training the day
before, counts who is coming from 👍 reactions, reminds the team and warns the trainers when
too few players are in, and posts a rules quiz.

## What it does

One training, at time T (the practice start of the season, or `EXCEPTIONAL_TIME`):

| When | What | Where |
|---|---|---|
| T-24h | **Announcement**: location, start (and throwing) time; react 👍 or 👎 | Team chat |
| T-24h | **Key request**: key holders react 👍 if bringing the hall key, 😢 if they have it but can't come (per-season toggle) | Team chat |
| T-24h | **Trainer request**: who coaches (`ENABLE_TRAINER_MESSAGES`) | Trainer chat |
| T-24h | **Quiz question** (`RULES_QUIZ_ENABLED`) | Rules chat |
| T-24h + `RULES_ANSWER_DELAY_MINUTES` | **Quiz answer**, behind a spoiler | Rules chat |
| T-`REMINDER_HOURS_BEFORE` (3h) | **Attendance reminder**, only if 👍 < threshold | Team chat, reply to the announcement |
| T-`CANCEL_HOURS_BEFORE` (1h) | **Cancellation notice**, only if still 👍 < threshold | Trainer chat |

- The T-24h run is a daily cron at each practice time: it posts if a training starts at that
  time tomorrow. The announcement goes out 24h before the **regular** time, even when
  `EXCEPTIONAL_TIME` moves the training; the checks count from the new start.
- Only 👍 counts. The threshold is `WINTER_MIN_ATTENDANCE` / `SUMMER_MIN_ATTENDANCE`.
- The announcement, trainer request and attendance reminder are written by the LLM when Ollama is
  enabled, else from templates (also the fallback when the LLM fails or takes over 3 min). The key
  request and cancellation notice are always templates.
- A failed announcement is retried once 10 min later, a failed quiz question too; what still
  failed is reported to the admin chat. One failed message never stops the others.
- A cancelled training (`EXCEPTIONAL_CANCELLED=true`) gets nothing in the team or trainer chat;
  the quiz still goes out.
- Restart-safe: on startup the bot re-arms the next training's checks and the pending quiz answer,
  reading the chat history to skip what was already sent. A check whose time passed runs at once.

> **Why a user account is required.** The Telegram **Bot API cannot read reactions**. Both
> reaction-read methods (`messages.getMessagesReactions`, `messages.getMessageReactionsList`)
> are documented *"Only users can use this method"*. So the bot writes the messages, and a
> separate MTProto client, logged in as **your own Telegram account**, reads the counts and
> the chat history. Setup: [MTProto setup](#mtproto-setup).

## Setup

### Prerequisites

- Node.js at the `NODE_VERSION` of `Dockerfile` (local runs)
- Docker with Compose (deployment)
- A bot token from [@BotFather](https://t.me/BotFather)

### Chat ids

1. Add the bot to the chat and send a message
2. Open `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates` (before the bot runs: while it polls, Telegram answers a conflict)
3. Find `"chat":{"id":-100…}` (negative for groups); a topic's id is its `message_thread_id`

### `.env`

```bash
cp .env.example .env    # then fill it in, see Configuration
```

### MTProto setup

The bot also logs in as **your own Telegram account** to read reactions and history. Three
values are needed.

**Get `api_id` / `api_hash`:**

1. Go to [my.telegram.org](https://my.telegram.org) and log in with the phone number of the
   account that is **in the frisbee group**. Telegram sends the login code *inside the
   Telegram app*, not by SMS.
2. Click **API development tools**.
3. Fill the form — *App title*: `frisbee-bot`, *Short name*: `frisbeebot`, *Platform*: `Other`.
4. Copy the resulting **`api_id`** (a number) and **`api_hash`** (32-char hex) into `.env`.

**Mint your session string:**

```bash
npm run mtproto:login     # run on your machine, not in Docker - it needs a terminal
```

It asks for your phone number, then the login code Telegram sends you in-app, then your 2FA
password if you have one. Paste the printed string into `.env` as `TELEGRAM_SESSION`.

```env
TELEGRAM_API_ID=1234567
TELEGRAM_API_HASH=0123456789abcdef0123456789abcdef
TELEGRAM_SESSION=1BQANOTEuMTA4LjU2...
```

> ### ⚠️ Treat `TELEGRAM_SESSION` like a password
> Unlike a bot token, it grants **full access to your Telegram account** — it can read every
> chat you are in and send messages as you. A leak is an *account takeover*. Never commit it,
> never log it, never paste it anywhere.
>
> To revoke: Telegram → **Settings → Devices** → terminate the session.

The account must be a **member** of the team chat (reactions, announcement), the trainer chat
(already-sent cancellation notices) and the rules chat (asked questions). At startup the bot
logs an error for each of these chats the account cannot see. Reactions must be enabled in the
team chat with 👍 available.

### Run

```bash
npm run docker:up   # bot + Ollama in Docker, pulls the model
npm run dev         # or the bot alone, from src/; point OLLAMA_HOST at an Ollama, or set OLLAMA_ENABLED=false
```

The log says `Dot started` with the season, location and LLM when it is up, and
`GET /health` answers 200. Check it with `/status` in the admin chat.

## Configuration

All from environment variables (`.env`, read by `docker-compose.yml`). The bot refuses to start
with a message naming every invalid one. Booleans: `true`, anything else is false; empty = default.

| Variable | Default | Meaning |
|---|---|---|
| **Telegram** | | |
| `TELEGRAM_BOT_TOKEN` | required | Bot token |
| `TEAM_CHAT_ID` | required | Team chat |
| `TEAM_CHAT_THREAD_ID` | | Team chat topic |
| `TRAINER_CHAT_ID` | required | Trainer chat |
| `TRAINER_CHAT_THREAD_ID` | | Trainer chat topic |
| `ADMIN_CHAT_ID` | required | Admin chat: admin commands, failure alerts |
| `ENABLE_TRAINER_MESSAGES` | `true` | Trainer request and cancellation notice |
| **MTProto** ([setup](#mtproto-setup)) | | |
| `TELEGRAM_API_ID` | required | From my.telegram.org |
| `TELEGRAM_API_HASH` | required | From my.telegram.org |
| `TELEGRAM_SESSION` | required | Secret, from `npm run mtproto:login` |
| **Seasons** (`WINTER_*`, `SUMMER_*`) | | |
| `WINTER_START_DATE`, `SUMMER_START_DATE` | required | `month:day`, e.g. `9:15`; a season ends the day before the other starts |
| `WINTER_LOCATION`, `SUMMER_LOCATION` | required | Name, or `[Name](url)` to link it |
| `WINTER_PRACTICE_DAYS`, `SUMMER_PRACTICE_DAYS` | required | `day:HH:MM,…`, one per weekday, 0 = Sunday … 6 = Saturday; e.g. `2:20:30,6:21:00` |
| `WINTER_THROWING_MINUTES_BEFORE`, `SUMMER_THROWING_MINUTES_BEFORE` | `0` | Throwing session shown this long before the start, 0 = none |
| `WINTER_KEY_MESSAGE_ENABLED`, `SUMMER_KEY_MESSAGE_ENABLED` | `true` | Key request |
| **Attendance** | | |
| `WINTER_MIN_ATTENDANCE`, `SUMMER_MIN_ATTENDANCE` | `8` | 👍 needed, else reminder then cancellation notice |
| `REMINDER_HOURS_BEFORE` | `3` | Attendance reminder, hours before the start |
| `CANCEL_HOURS_BEFORE` | `1` | Cancellation notice, hours before the start; must be below `REMINDER_HOURS_BEFORE` |
| **Exceptional training** | | Applies to **every** training until removed and redeployed |
| `EXCEPTIONAL_LOCATION` | | Replaces the season location |
| `EXCEPTIONAL_TIME` | | `HH:MM`, replaces the start time |
| `EXCEPTIONAL_CANCELLED` | `false` | Nothing sent to team or trainers; `/training` says cancelled |
| **Rules quiz** ([details](#rules-quiz)) | | |
| `RULES_QUIZ_ENABLED` | `false` | Quiz question with each announcement |
| `RULES_CHAT_ID` | required if enabled | Group or channel (starts with `-`), not a private chat |
| `RULES_CHAT_THREAD_ID` | | Rules chat topic |
| `RULES_ANSWER_DELAY_MINUTES` | `60` | Between the question and its answer |
| `RULES_SIGNALS_EVERY_OTHER` | `false` | Every other question is a hand signal |
| **LLM** | | |
| `OLLAMA_ENABLED` | `false` (Docker: `true`) | LLM-written posts |
| `OLLAMA_HOST` | `http://localhost:11434` | Local runs only; Docker uses the `ollama` service |
| `OLLAMA_MODEL` | `llama3.2:3b` | Model, pulled by `ollama-setup` in Docker. Set `qwen3:4b-instruct`: the prompts are tuned on it, and `llama3.2:3b` often broke the announcement layout in tests |
| **Docker only** | | |
| `TZ` | `Europe/Brussels` | Zone of the schedule and every date (locally: the machine's) |
| `APP_PORT` | `3004` | Host port of the health server (container: 3004) |
| `OLLAMA_VERSION` | `0.40.17` | `ollama/ollama` image tag |
| `OLLAMA_MEMORY_LIMIT` | `5G` | Ollama container memory limit |
| `OLLAMA_MEMORY_RESERVATION` | `4G` | Ollama container memory reservation |

A new variable goes in `src/config/env.ts`, the `environment:` list of `docker-compose.yml`,
`.env.example` and this table (tests check all four).

## Commands

Same list as `/help` in the admin chat (a test keeps them equal). Elsewhere, `/help` shows the
public ones only; admin commands only run in the admin chat and are ignored silently elsewhere.

```
/start - Meet dot
/help - List the commands
/info - Show the season schedules
/training - Show the next training
/quiz - Practise with a random rules quiz question (private chat)

Admin only:
/preview - Preview what the next training gets
/send_to_team - Post the announcement to the team chat
/send_to_all - Post the announcement, requests and quiz question now
/attendance - Show how many players are in so far
/quiz_preview [id] - Preview a quiz question and its answer here
/quiz_post - Post the next quiz question to the rules chat
/quiz_answer - Post the answer to the latest quiz question now
/status - Show what the bot will do next
```

- `/training`: weekday, date, countdown, time, location; once announced, "N of M players in" with
  a link to the announcement (count cached 1 min, left out when it can't be read within 5 s).
- `/quiz`: see [Practice](#practice). Ignored in groups.
- `/preview`: buttons pick the message, as the next training would get it: everything the
  T-24h run posts, or one of announcement, key request, trainer request, attendance reminder,
  cancellation notice (sample counts), and LLM or template when Ollama is enabled. Previews stay
  in the admin chat; it says when a message would not be sent (disabled, cancelled).
- `/send_to_all`: the T-24h run now, with a sent / skipped / failed line per message.
- `/attendance`: live 👍 count on the announcement vs the threshold.
- `/status`: next training, announcement (posted or due), players in, reminder and cancellation
  checks (armed, ran or skipped), quiz answer due, Telegram / MTProto / LLM up or down, version
  and uptime. Changes nothing.

## Rules quiz

With each announcement, the bot posts a quiz poll on the rules of Ultimate to the rules chat.
Voters see the right option as soon as they vote. `RULES_ANSWER_DELAY_MINUTES` later, it replies
with the answer, explanation and rule link, behind a spoiler.

- Questions match the season: indoor (EUF) ones in winter, outdoor ones in summer.
- Rounds: the least-asked questions of the mode come first, counted from the rules chat history.
  The difficulty changes from one question to the next when possible.
- `RULES_SIGNALS_EVERY_OTHER=true`: hand signals and the other questions alternate, each with its
  own round.
- The bot must be able to post in `RULES_CHAT_ID`; the MTProto account must be a member (it reads
  the history).
- `/quiz_preview [id]` shows a question and its answer in the current chat; without an id, it
  picks the way the scheduler would. Nothing is posted to the rules chat.

### Practice

In a private chat with the bot, `/quiz` sends a random question of the next training's mode,
rendered like `/quiz_preview`: poll, then the answer behind a spoiler. Buttons under the answer:
`Another` (same pool), `Indoor`, `Outdoor`, `Signals`. One question every 5 s per chat. Practice
never touches the rules chat: nothing posted or read there, so the rotation is unchanged.

### Adding questions

The question bank lives in `src/quiz/data/`, one `QuizBatch` file per source document:
its `source` (`title`, `url`) and its `questions`. A new file must be added to
`QUIZ_BATCHES` in `index.ts`.

```ts
{
  id: 'in_01',               // Hashtag-safe, never renamed once posted
  difficulty: 'easy',        // easy | medium | hard
  modes: INDOOR_ONLY,        // ALL_MODES, OUTDOOR_ONLY or INDOOR_ONLY
  ref: '9.5.1',              // Optional: WFDF rule number, linked on urules.org
  question: 'What is the standard size of an indoor field (EUF)?',
  answer: '40 × 20 metres',
  wrong: ['100 × 37 metres', '60 × 30 metres', '30 × 15 metres'],  // Shuffled with the answer
  explanation: 'Indoors (EUF), the field is 40 × 20 metres...',     // Optional
  image: 'assets/signals/01-foul.png',  // Optional: photo sent before the poll
  answerImage: 'assets/...png'          // Optional: photo sent with the answer
}
```

The bot remembers which questions it asked by id, so an id must never be renamed once posted.
`npm test` checks the bank against Telegram's poll limits. Preview a new question with
`/quiz_preview <id>`.

Hand-signal images in `assets/signals/` are cropped from the WFDF Hand Signals PDF.

**Sources and licence.** Questions are adapted from the
[WFDF Rules of Ultimate 2025-2028](https://rules.wfdf.sport/) and related WFDF rules
documents, © World Flying Disc Federation, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Indoor questions are adapted
from the [EUF Indoor Rules Appendix](https://www.ultimatefederation.eu/rules-of-ultimate).

## Health

The bot serves health endpoints on port 3004. Each dependency is `ok`, `disabled` or `down`;
probes time out after 5 s.

- **`GET /health`**: "the bot works": 503 only when Telegram is down (MTProto and Ollama are
  optional, templates are the LLM fallback). Used by the compose healthcheck.
  ```json
  {
    "status": "ok",
    "checks": {
      "telegram": { "status": "ok", "responseTimeMs": 112 },
      "mtproto": { "status": "down" },
      "ollama": { "status": "disabled" }
    },
    "timestamp": "2026-11-15T23:50:01.000Z"
  }
  ```
- **`GET /health/telegram`**, **`/health/mtproto`**, **`/health/ollama`**: one dependency, 503
  when it is not `ok` (Ollama disabled included).
  ```json
  { "name": "ollama", "status": "down", "responseTimeMs": 5001, "error": "Ollama did not answer within 5000ms", "timestamp": "..." }
  ```

MTProto status is the reader's connection state (no request); a request that finds the
connection dead reconnects and retries once.

Uptime Kuma: HTTP monitors on `http://frisbee-bot:3004/health` (bot) and
`http://frisbee-bot:3004/health/ollama` (LLM), 60 s interval.

## Deployment

**Production**: Dokploy redeploys on every push to `main`, with `docker-compose.yml` plus
`docker-compose.prod.yml` (only the bot joins `dokploy-network`, Ollama stays private). Secrets
live in `.env` on the host, never committed.

`docker-compose.yml` runs three services:
- `frisbee-bot`: the bot (`node dist/main.js`, multi-stage image, `node` user), health port on
  `APP_PORT`, healthcheck on `/health`. It starts without waiting for Ollama: templates cover a
  missing LLM.
- `ollama`: the LLM, port 11434 on `127.0.0.1` only (for `npm run dev`).
- `ollama-setup`: pulls `OLLAMA_MODEL` once, then exits.

On SIGTERM the bot stops polling, timers, cron, health server and MTProto, within 5 s.

**Docker, locally** (bot + Ollama, pulls the model): `npm run docker:up`.

**Release**: on `main`, after a user-visible change ships,
`npm run release -- patch|minor|major` (bumps `version`, commits, tags `vX.Y.Z`), then
`git push --follow-tags`. `/status` shows the version.

## Development

```bash
npm install
npm run dev             # Run the bot from src/, restarts on change
npm run verify          # Type-check, lint, knip, tests: run before every push
npm test                # Tests
npm run test:coverage   # Tests with coverage thresholds
npm run lint            # Lint + formatting check
npm run format          # Fix lint + formatting
npm run type-check      # Types (src, scripts)
npm run check           # Type-check, lint, knip
npm run build           # Compile to dist/
npm start               # Run dist/main.js (build first)
npm run smoke           # Import the built app (ESM check)
npm run mtproto:login   # Mint TELEGRAM_SESSION
```

CI runs `verify`, `test:coverage`, `build`, `smoke` and `docker build`. Engineering rules:
[`ADR.md`](ADR.md), summed up in [`CLAUDE.md`](CLAUDE.md).

### Project structure

The [hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/) (ports and adapters), one hexagon per
feature; everything that touches the outside world is an adapter. Rules: [DOT-001](ADR.md).

```
src/
├── main.ts              # Entry point: config, real clients, process signals
├── app.ts               # Composition root: wires adapters to ports, start, stop
├── config/              # One zod schema over env, readEnv
├── training/            # Training hexagon
│   ├── domain/          # Seasons, attendance check times, skip rules, markers, templates, LLM prompts
│   ├── application/     # Announcer, attendance checks, LLM messages, previews
│   └── ports.ts         # Messenger, TrainingHistory, TextWriter, Timer
├── quiz/                # Rules quiz hexagon
│   ├── domain/          # Questions, picker, tag, poll and answer formatting
│   ├── application/     # Quiz service (post question, post answer), publisher, practice
│   ├── ports.ts         # Messenger, QuizHistory, Timer, NextTraining (season mode, implemented in app.ts)
│   └── data/            # Question bank
├── adapters/
│   ├── telegram/        # Outbound: sender, Bot API helpers
│   ├── mtproto/         # Outbound: MTProto client and history, training and quiz history lookups
│   ├── ollama/          # Outbound: LLM writer
│   ├── commands/        # Inbound: registry (routing, admin guard, menus, /help), public, training, quiz, status
│   ├── scheduler/       # Inbound: daily cron and retry, check timers
│   └── http/            # Inbound: health server
└── shared/              # Domain-free helpers: chat target, time, formatting, logger, async, emojis, reports
scripts/                 # mtproto:login, smoke
assets/signals/          # Hand-signal images
```

A feature folder owns its types and declares in `ports.ts` what it needs from outside. `shared/` imports no
feature; features import no I/O library, adapter nor other feature; inbound adapters call use cases and take only
types from `domain/`; adapters import none of each other; only `main.ts` and `app.ts` import adapters (lint).
Files are camelCase. Imports across folders go through the `#` alias for `src/` (`#shared/time`), siblings stay `./` (lint).

```mermaid
flowchart LR

node_main["Entry point<br/>[main.ts]"]
node_app["Composition root<br/>[app.ts]"]

subgraph group_inbound["Inbound adapters"]
  node_commands["commands/"]
  node_scheduler["scheduler/"]
  node_http["http/"]
end

subgraph group_feature["Feature hexagon: training, quiz"]
  node_application["Use cases<br/>[application/]"]
  node_domain["Pure decisions<br/>[domain/]"]
  node_ports["Interfaces<br/>[ports.ts]"]
end

subgraph group_outbound["Outbound adapters"]
  node_telegram["telegram/"]
  node_mtproto["mtproto/"]
  node_ollama["ollama/"]
end

node_main -->|"builds clients, starts"| node_app
node_app -->|"plugs in"| group_inbound
node_app -->|"plugs in"| group_outbound
group_inbound -->|"call"| node_application
node_application -->|"decides with"| node_domain
node_application -->|"reaches outside through"| node_ports
group_outbound -.->|"implement"| node_ports

classDef toneBlue fill:#dbeafe,stroke:#2563eb,stroke-width:1.5px,color:#172554
classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
classDef toneRose fill:#ffe4e6,stroke:#e11d48,stroke-width:1.5px,color:#881337
class node_main,node_app,node_commands,node_scheduler,node_http toneBlue
class node_application,node_domain,node_ports toneAmber
class node_telegram,node_mtproto,node_ollama toneRose
```

### Architecture

Generated by [gitdiagram.com](https://gitdiagram.com/thetisiboth/dot): the files each flow goes
through, dashed arrows for an indirect hop (a port, an external service). The hexagon boundaries
are in the overview of [Project structure](#project-structure). `shared/` (time, formatting,
logger, async, emojis) is used by all of them, so its arrows are left out. A structure change
updates this diagram in the same PR ([DOT-011](ADR.md)).

```mermaid
%% Generated by https://gitdiagram.com/thetisiboth/dot
flowchart TD

subgraph group_core_orchestration["Core orchestration"]
  node_main_entry["Main entrypoint<br/>[main.ts]"]
  node_app_composition["App composition<br/>[app.ts]"]
  node_config_env["Environment config<br/>[env.ts]"]
end

subgraph group_training_workflow["Training workflow"]
  node_season_manager["Season manager<br/>[season.ts]"]
  node_training_messages["Training messages<br/>[messages.ts]"]
  node_training_templates["Templates and prompts<br/>[templates.ts]"]
  node_training_announcer["Training announcer<br/>[announcer.ts]"]
  node_attendance_checks["Attendance checks<br/>[attendance.ts]"]
end

subgraph group_quiz_workflow["Rules quiz"]
  node_quiz_service["Quiz service<br/>[service.ts]"]
  node_quiz_publisher["Quiz publisher<br/>[publisher.ts]"]
  node_quiz_data["Quiz question bank"]
end

subgraph group_telegram_adapters["Telegram adapters"]
  node_scheduler["Daily scheduler<br/>[schedule.ts]"]
  node_telegram_sender["Telegram sender<br/>[sender.ts]"]
  node_mtproto_client["MTProto client<br/>[client.ts]"]
  node_mtproto_history["Chat history reader<br/>[history.ts]"]
  node_training_history["Training history<br/>[trainingHistory.ts]"]
  node_quiz_history["Quiz history<br/>[quizHistory.ts]"]
  node_llm_writer["Ollama writer<br/>[llmWriter.ts]"]
  node_command_registry["Command registry<br/>[registry.ts]"]
  node_command_bundle["Command bundle<br/>[index.ts]"]
  node_training_commands["Training commands<br/>[training.ts]"]
  node_status_commands["Status commands<br/>[status.ts]"]
  node_quiz_commands["Quiz commands<br/>[quiz.ts]"]
  node_health_server["Health server<br/>[server.ts]"]
end

node_player_actor(("Team player"))
node_monitor_actor(("Monitoring service"))
node_telegram_service["Telegram service"]
node_ollama_service["Ollama service"]

node_main_entry -->|"builds app"| node_app_composition
node_main_entry -->|"loads config"| node_config_env
node_main_entry -->|"creates client"| node_mtproto_client
node_app_composition -->|"creates manager"| node_season_manager
node_app_composition -->|"wires writer"| node_llm_writer
node_app_composition -->|"wires messages"| node_training_messages
node_app_composition -->|"creates connection"| node_mtproto_client
node_app_composition -->|"creates history"| node_mtproto_history
node_app_composition -->|"starts schedule"| node_scheduler
node_app_composition -->|"routes commands"| node_command_registry
node_app_composition -->|"wires announcer"| node_training_announcer
node_app_composition -->|"wires attendance"| node_attendance_checks
node_app_composition -->|"wires quiz"| node_quiz_service
node_scheduler -->|"triggers announcer"| node_training_announcer
node_scheduler -->|"triggers attendance"| node_attendance_checks
node_scheduler -->|"triggers quiz"| node_quiz_service
node_training_announcer -->|"uses messages"| node_training_messages
node_training_announcer -->|"tracks attendance"| node_attendance_checks
node_attendance_checks -->|"uses messages"| node_training_messages
node_attendance_checks -->|"uses season"| node_season_manager
node_attendance_checks -->|"reads history"| node_training_history
node_attendance_checks -.->|"reads reactions"| node_mtproto_client
node_attendance_checks -.->|"sends messages"| node_telegram_sender
node_training_announcer -.->|"sends announcement"| node_telegram_sender
node_training_messages -->|"delegates writing"| node_llm_writer
node_training_messages -->|"uses templates"| node_training_templates
node_llm_writer -->|"calls chat"| node_ollama_service
node_mtproto_history -->|"requests via"| node_mtproto_client
node_training_history -->|"extends search"| node_mtproto_history
node_quiz_history -->|"extends search"| node_mtproto_history
node_quiz_service -->|"posts question"| node_quiz_publisher
node_quiz_service -->|"reads bank"| node_quiz_data
node_quiz_service -->|"reads history"| node_quiz_history
node_quiz_publisher -.->|"sends quiz"| node_telegram_sender
node_telegram_sender -.->|"writes via API"| node_telegram_service
node_mtproto_client -->|"connects via"| node_telegram_service
node_command_bundle -->|"includes training"| node_training_commands
node_command_bundle -->|"includes status"| node_status_commands
node_command_bundle -->|"includes quiz"| node_quiz_commands
node_training_commands -->|"uses registry"| node_command_registry
node_health_server -->|"probes Telegram"| node_telegram_service
node_health_server -->|"probes MTProto"| node_mtproto_client
node_health_server -.->|"probes Ollama"| node_ollama_service
node_monitor_actor -.->|"probes health"| node_health_server
node_player_actor -.->|"reacts thumbs-up"| node_telegram_service

click node_main_entry "https://github.com/thetisiboth/dot/blob/main/src/main.ts"
click node_app_composition "https://github.com/thetisiboth/dot/blob/main/src/app.ts"
click node_config_env "https://github.com/thetisiboth/dot/blob/main/src/config/env.ts"
click node_season_manager "https://github.com/thetisiboth/dot/blob/main/src/training/domain/season.ts"
click node_training_messages "https://github.com/thetisiboth/dot/blob/main/src/training/application/messages.ts"
click node_training_templates "https://github.com/thetisiboth/dot/blob/main/src/training/domain/templates.ts"
click node_training_announcer "https://github.com/thetisiboth/dot/blob/main/src/training/application/announcer.ts"
click node_attendance_checks "https://github.com/thetisiboth/dot/blob/main/src/training/application/attendance.ts"
click node_quiz_service "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/service.ts"
click node_quiz_publisher "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/publisher.ts"
click node_quiz_data "https://github.com/thetisiboth/dot/tree/main/src/quiz/data"
click node_scheduler "https://github.com/thetisiboth/dot/blob/main/src/adapters/scheduler/schedule.ts"
click node_telegram_sender "https://github.com/thetisiboth/dot/blob/main/src/adapters/telegram/sender.ts"
click node_mtproto_client "https://github.com/thetisiboth/dot/blob/main/src/adapters/mtproto/client.ts"
click node_mtproto_history "https://github.com/thetisiboth/dot/blob/main/src/adapters/mtproto/history.ts"
click node_training_history "https://github.com/thetisiboth/dot/blob/main/src/adapters/mtproto/trainingHistory.ts"
click node_quiz_history "https://github.com/thetisiboth/dot/blob/main/src/adapters/mtproto/quizHistory.ts"
click node_llm_writer "https://github.com/thetisiboth/dot/blob/main/src/adapters/ollama/llmWriter.ts"
click node_command_registry "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/registry.ts"
click node_command_bundle "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/index.ts"
click node_training_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/training.ts"
click node_status_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/status.ts"
click node_quiz_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/quiz.ts"
click node_health_server "https://github.com/thetisiboth/dot/blob/main/src/adapters/http/server.ts"

classDef toneNeutral fill:#f8fafc,stroke:#334155,stroke-width:1.5px,color:#0f172a
classDef toneBlue fill:#dbeafe,stroke:#2563eb,stroke-width:1.5px,color:#172554
classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
classDef toneMint fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
classDef toneRose fill:#ffe4e6,stroke:#e11d48,stroke-width:1.5px,color:#881337
classDef toneIndigo fill:#e0e7ff,stroke:#4f46e5,stroke-width:1.5px,color:#312e81
classDef toneTeal fill:#ccfbf1,stroke:#0f766e,stroke-width:1.5px,color:#134e4a
class node_main_entry,node_app_composition,node_config_env toneBlue
class node_season_manager,node_training_messages,node_training_templates,node_training_announcer,node_attendance_checks toneAmber
class node_quiz_service,node_quiz_publisher,node_quiz_data toneMint
class node_scheduler,node_telegram_sender,node_mtproto_client,node_mtproto_history,node_training_history,node_quiz_history,node_llm_writer,node_command_registry,node_command_bundle,node_training_commands,node_status_commands,node_quiz_commands,node_health_server toneRose
class node_player_actor,node_monitor_actor,node_telegram_service,node_ollama_service toneIndigo
```

## Glossary

One word per concept, one concept per word, in code, logs and docs.

| Term | Meaning | Not |
|---|---|---|
| dot | The product: this bot | "Ultimate Frisbee Training Bot", `ultimate-frisbee-bot` |
| Training | One practice: start, location, season | "practice day", "training info" |
| Announcement | Team-chat post 24h before; its 👍 count is the attendance | "poll", "scheduled message", "reminder", "team message" |
| Key request | Who brings the hall key | "key message" |
| Trainer request | Trainer-chat post asking who coaches | "trainer check message" |
| Attendance reminder | Reply to the announcement when below threshold | "reminder" alone |
| Cancellation notice | Trainer-chat post when still below threshold | "cancellation message" |
| Quiz question / answer | Rules quiz. "Poll" only means a Telegram poll | "rule" in command names |
| Team / trainer / rules / admin chat | A `ChatTarget` (chat id + optional topic) | bare `chatId` |
| Use case | One action a feature performs, in its `application/` | "handler" (that is the inbound adapter's part) |
| Port | Interface in a feature's `ports.ts` for what it needs from outside, in domain types | "gateway", "client" |
| Adapter | Code in `src/adapters/` that talks to one technology: inbound calls use cases, outbound implements ports | "infrastructure", "infra" |
| Composition root | `app.ts`: plugs adapters into ports | "wiring", "bootstrap" |

### Voice

Every text the bot sends, LLM prompts included:

- Short: one idea per line, facts first, no filler.
- Friendly, like a teammate: plain English, never corporate, pushy or guilt-tripping.
- Glossary words, so a post, a command reply and an error say the same thing the same way.

## Troubleshooting

**Bot exits right after starting:**
- The log names every invalid variable: fix `.env`
- "Telegram polling stopped": wrong token, or another instance polls with the same token

**Messages not sent:**
- Chat ids correct (negative for groups), bot a member; in a channel, the bot must be admin
- Admin chat: failed scheduled posts are reported there

**No attendance reminder / cancellation notice:**
- `/status`: MTProto up? checks armed?
- Startup log: an error per chat the MTProto account cannot see; the account must be a member
- `/attendance`: is the announcement found, what is the count?

**LLM posts look like templates:**
- `OLLAMA_ENABLED=true`, `/health/ollama` ok
- Ollama running: `docker logs frisbee-ollama`
- Templates are the fallback when the LLM fails or is too slow
