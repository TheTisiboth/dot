# Configuration

All from environment variables (`.env`, read by `docker-compose.yml`). The bot refuses to start
with a message naming every invalid one. Booleans: `true`, anything else is false; empty means
the default.

**Team settings** (seasons, attendance, `ENABLE_TRAINER_MESSAGES`, `OLLAMA_ENABLED`,
`RULES_QUIZ_ENABLED`, `RULES_ANSWER_DELAY_MINUTES`, `RULES_SIGNALS_EVERY_OTHER`) live in the
database: their variables only seed an empty one, at the first start. From then on they are
edited in the database ([ADR DOT-003](../ADR.md#dot-003-explicit-dependencies-one-composition-root)),
and changing the variable changes nothing.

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
| **Database** ([setup](setup.md#database)) | | |
| `DATABASE_URL` | required | SQLite file, `file:<path>`, e.g. `file:./data/dot.db`; Docker sets `file:/data/dot.db`, on the `dot_data` volume |
| `TRAINING_PURGE_ENABLED` | `false` | `true`: the weekly purge (at startup, then Monday 04:30) deletes training rows `TRAINING_RETENTION_DAYS` after their training ([ADR DOT-012](../ADR.md#dot-012-retention-of-training-rows)); `false`: a dry run that logs how many it would delete |
| `TRAINING_RETENTION_DAYS` | `365` | Days a training's rows (posts sent, reactions with Telegram user ids) are kept after it started, a whole number from 1: how far back players see their own attendance on the panel |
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
| **Rules quiz** ([details](quiz.md)) | | |
| `RULES_QUIZ_ENABLED` | `false` | Quiz question with each announcement |
| `RULES_CHAT_ID` | required if enabled | Group or channel (starts with `-`), not a private chat |
| `RULES_CHAT_THREAD_ID` | | Rules chat topic |
| `RULES_ANSWER_DELAY_MINUTES` | `60` | Between the question and its answer |
| `RULES_SIGNALS_EVERY_OTHER` | `false` | Every other question is a hand signal |
| **Tournaments** | | |
| `TOURNAMENT_CHAT_ID` | | Group or channel (starts with `-`) where a tournament added on the panel is posted, unless whoever adds it unticks the post, and where the team is reminded at 10:00, a week before an application deadline, if it has not applied. No post without it |
| `TOURNAMENT_CHAT_THREAD_ID` | | Tournament chat topic |
| **Shared calendar** ([setup](setup.md#shared-calendar)) | | Off unless the first three are set together |
| `CALENDAR_URL` | | The Nextcloud calendar's private CalDAV link (https), where the bot writes trainings and tournaments |
| `CALENDAR_USER` | | A Nextcloud user who may edit it |
| `CALENDAR_PASSWORD` | | Secret: an app password of that user |
| `CALENDAR_PUBLIC_URL` | | The calendar's public link (https), shown on the panel's Calendar page; no link there without it |
| **Admin panel** | | Off unless the first three are set together |
| `PANEL_URL` | | The panel's https origin, routed to the bot's port 3004 |
| `PANEL_OIDC_CLIENT_ID` | | BotFather, the bot, Login Widget: Client ID. Allowed URLs there: `<PANEL_URL>/auth/callback` |
| `PANEL_OIDC_CLIENT_SECRET` | | BotFather, Login Widget: Client Secret |
| `OWNER_TELEGRAM_ID` | | The owner's Telegram user id: an admin even outside the admin chat, told of quiz change requests in private |
| `PANEL_GUEST_KEY` | | Secret, 32 characters or more (`openssl rand -hex 32`): opens the [guest link](setup.md#guest-link). No guests without it |
| **LLM** | | |
| `OLLAMA_ENABLED` | `false` (Docker: `true`) | LLM-written posts |
| `OLLAMA_HOST` | `http://localhost:11434` | Local runs only; Docker uses the `ollama` service |
| `OLLAMA_MODEL` | `llama3.2:3b` | Model, pulled by `ollama-setup` in Docker. Set `qwen3:4b-instruct`: the prompts are tuned on it, and `llama3.2:3b` often broke the announcement layout in tests |
| **Docker only** | | |
| `TZ` | `Europe/Brussels` | Zone of the schedule and every date (locally: the machine's) |
| `APP_PORT` | `3004` | Host port of the health server (container: 3004) |
| `OLLAMA_VERSION` | `0.40.17` | `ollama/ollama` image tag |
| `OLLAMA_MEMORY_LIMIT` | `3.5G` | Ollama container memory limit, swap included: past it Ollama is killed, the Pi keeps running (peak with `qwen3:4b-instruct`: 3.0 GiB) |
| `OLLAMA_MEMORY_RESERVATION` | `3G` | Ollama container memory reservation; at most the limit, or the container does not start |


One training is cancelled or moved from the admin chat (`/cancel`, `/move`, undone with
`/overrides`), not with a variable. The announcement goes out 24h before the **regular** time even
when the training is moved; the attendance checks count from the new start. A cancelled training
still gets its quiz question. A second move keeps what the first changed, and so does a cancel. A cancel from the panel can give a
reason: the team reads it in the change notice and `/training`, the panel on its Trainings page and calendar
(days ahead only), anyone in the shared calendar; a later move drops it.

A change from the panel can also give a title, what the training is instead, like "Testspiel vs Disc Devils": same
slot, so the announcement, its 👍, the key request and the attendance checks stay, named so; no trainer request,
and no LLM text, the prompts speak of a training. Already announced, the team gets one reply that their 👍 still
counts. A cancel keeps the title, so the team hears what is off; only an undo takes it away. The shared calendar and
the panel show it (days ahead only). An extra training gets one the same way, once added.

A training on a day without one is added from the panel's Trainings page: the form starts from the season's
place and the time of its first weekly training, and changes nothing in the settings. Players needed, throwing
time and key request are the season's. It is announced 24h before, then moved and cancelled like the others; a
move or cancel undone brings it back as it was added. One training a day, so a day that has one is refused.

A trainer can also announce a training of the next 8 weeks, or a later extra one, from the panel's Trainings page:
the announcement, key request and trainer request go out at once, each naming the
training's day. The run 24h before then sends its quiz question alone. After `/send_to_team`, which posts the
announcement alone, that run still sends the key and trainer requests.

A settings save from the panel is refused while it would drop an announced, cancelled or moved training, or
change the place of an announced one: save once that training is over, or undo its change first. Also while it
would put a weekly training on the day of an extra one: save once that day is over.

A new variable goes in `src/config/env.ts`, the `environment:` list of `docker-compose.yml`,
`.env.example` and this table (tests check all four).
