# dot 🥏

![Status](https://status.leojan.fr/api/badge/3/status) ![Uptime](https://status.leojan.fr/api/badge/3/uptime/24)

[Monitoring status page](https://status.leojan.fr/status/bot)

A TypeScript Telegram bot for Ultimate Frisbee trainings: it announces each training the day
before, counts who is coming from 👍 reactions, reminds the team and warns the trainers when
too few players are in, and posts a rules quiz.

## What it does

For a training at time T:

| When | What | Where |
|---|---|---|
| T-24h | **Announcement**: location and time; react 👍 or 👎 | Team chat |
| T-24h | **Key request**: who brings the hall key (per season) | Team chat |
| T-24h | **Trainer request**: who coaches | Trainer chat |
| T-24h | **Quiz question**, then its answer `RULES_ANSWER_DELAY_MINUTES` later | Rules chat |
| T-3h | **Attendance reminder**, if 👍 < threshold | Team chat |
| T-1h | **Cancellation notice**, if still below | Trainer chat |

- Only 👍 counts, against `WINTER_MIN_ATTENDANCE` / `SUMMER_MIN_ATTENDANCE`.
- With Ollama on, an LLM writes the announcement, trainer request and attendance reminder;
  templates otherwise, and whenever the LLM fails.
- A failed post is retried once, then reported to the admin chat. After a restart the database
  tells what was already sent.
- Reactions reach the bot as Telegram sends them, and are kept in the database. What predates it is read
  by an MTProto client logged in as your own Telegram account ([setup](docs/setup.md#mtproto)).

## Quick start

```bash
cp .env.example .env     # fill it in: docs/configuration.md
npm run mtproto:login    # mints TELEGRAM_SESSION, see docs/setup.md#mtproto
npm run docker:up        # bot + Ollama
```

`/status` in the admin chat shows it is up.

## Commands

Same list as `/help` in the admin chat (a test keeps them equal). Admin commands run in the
admin chat only.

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
/attendance_backfill - Read who was in at past trainings back from the team chat
/cancel - Cancel one of the next trainings
/move <YYYY-MM-DD> <HH:MM|-> [location] - Move one training to a new time or place, the same day
/overrides - List the changed trainings, with Undo
/quiz_preview [id] - Preview a quiz question and its answer here
/quiz_post - Post the next quiz question to the rules chat
/quiz_answer - Post the answer to the latest quiz question now
/quiz_votes [all] - Recover the votes of the newest quiz poll that has none stored, or of all
/status - Show what the bot will do next
/health - Show each dependency: status, response time, error
```

## Docs

- [Setup and deployment](docs/setup.md): chat ids, MTProto, running, deploying, releasing
- [Configuration](docs/configuration.md): every environment variable
- [Rules quiz](docs/quiz.md): rotation, practice, adding questions
- [Operations](docs/operations.md): health endpoints, troubleshooting
- [Architecture](docs/architecture.md): hexagonal layout and diagrams
- [Development](docs/development.md): scripts, glossary, voice; rules in [`ADR.md`](ADR.md)
