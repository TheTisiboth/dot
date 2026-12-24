# Setup and deployment

## Prerequisites

- Node.js at the `NODE_VERSION` of `Dockerfile` (local runs), Docker with Compose (deployment)
- A bot token from [@BotFather](https://t.me/BotFather)

## Chat ids

1. Add the bot to the chat and send a message
2. Open `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates` while the bot is not running
   (Telegram answers a conflict while it polls)
3. Find `"chat":{"id":-100…}` (negative for groups); a topic's id is its `message_thread_id`

The bot posts and pins each tactic of the panel in `TACTIC_CHAT_THREAD_ID`, a topic of the team chat's group, where it needs the right to pin messages. A deleted tactic is unpinned. Each day at 10:00, and at a start after that, it posts and pins those that are not yet, such as the tactics added before the topic was set.

The bot posts new tournaments and deadline reminders in `TOURNAMENT_CHAT_ID`: it must be a member there, allowed to post in the topic, and an admin with the right to pin messages, for the posts of the tournaments ahead. The test bot is an admin of the test chats, the production bot of the production ones. Everyone in that chat sees who answered what for a tournament, and can answer.

## Team chat admin

Make the bot an admin of the team chat, every right switched off (but Pin messages if the tactic or the tournament topic is in that group): Telegram sends a bot the reactions of a
group only while it is an admin there, and the database counts the 👍 from them. As an admin the bot
receives every message of the chat; it handles only commands and reactions, and logs no message text.
Reactions must be on in the team chat, with 👍 available.
`/status` and `GET /health/reactions` say when the bot is no longer an admin.

Make it an admin of the trainer chat too, for the admin panel: Telegram answers who is in a chat
reliably only to its admins.

## Database

A SQLite file (`DATABASE_URL`), through Prisma. Each start applies the migrations of `prisma/migrations/`,
then the seed, then runs the bot; any failure stops the start.

- **Seed:** fills an empty quiz bank from the files of `src/quiz/data/`, its fixture; does nothing once
  the bank holds questions. The database is then the bank's source of truth: questions are edited there.
- **Edits:** from the admin panel's quiz pages: a trainer's or an admin's apply at once, a user's wait for
  their approval (on the panel's Quiz requests page, or the buttons of the owner's DM). Questions are archived, never
  deleted: their ids are in the quiz history. The fixture is only the seed of an empty bank.
- **Quiz history:** each post and answer is written to the database, the only place the rotation reads them.
- **Training posts:** each one sent (announcement, key and trainer requests, attendance reminder,
  cancellation notice) is written right after it goes out, however it was triggered; a crash in between
  can send it once more.
- **Reactions:** each reaction to a training post in the team chat is kept as its member's latest one
  (whether it holds 👍), from the Bot API's updates ([team chat admin](#team-chat-admin)); the 👍 count is
  the rows that do. They go with their post when it is purged.
- **Retention:** training rows are deleted a set number of days (365, panel Settings) after their training, by a job at startup and each
  Monday 04:30; quiz rows are kept ([ADR DOT-012](../ADR.md#dot-012-retention-of-training-rows)).
  While the purge is off there (the default), the job only logs how many rows it would delete.
- **Schema change:** edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <change>`, and commit
  the migration it writes.

## Run

```bash
npm run docker:up   # bot + Ollama in Docker, pulls the model
npm run dev         # or the bot alone; point OLLAMA_HOST at an Ollama, or leave AI-written messages off in the panel
```

Both apply the migrations and the seed first: locally, `data/dot.db` gets the whole quiz bank. It is up when
the log says `Dot started` and `GET /health` answers 200.

## Deployment

Dokploy redeploys on every push to `main`, with `docker-compose.yml` plus
`docker-compose.prod.yml` (only the bot joins `dokploy-network`). Secrets live in `.env` on the
host.

`docker-compose.yml` runs `frisbee-bot` (healthcheck on `/health`, starts without waiting for
Ollama), `ollama` (port 11434 on `127.0.0.1` only) and `ollama-setup` (pulls `OLLAMA_MODEL`
once). On SIGTERM the bot stops everything within 5 s.

## Admin panel

Required: the team settings (seasons, attendance, messages, the rules quiz) are set there. In @BotFather: the bot, **Login Widget**: copy the Client ID and Client Secret into
`PANEL_OIDC_CLIENT_ID` and `PANEL_OIDC_CLIENT_SECRET`, and add `<PANEL_URL>/auth/callback` to the
Allowed URLs. Then **Bot Settings, Configure Mini App**: enable it with `<PANEL_URL>` as its URL, so that inside Telegram,
where Telegram's login page cannot open the app it runs in, the login opens the panel as the bot's Mini App, already logged in.
In Dokploy, route the panel's domain (https) to the bot container's port 3004 and set
`PANEL_URL` to it, exactly as the browser's address bar shows it: the API refuses calls from any other
origin, and no other site may show the panel in a frame (Telegram Web gets only a link to open it in a tab). Set `OWNER_TELEGRAM_ID` to your Telegram user id.

On a phone, the panel installs as an app: **Add to Home Screen** in the browser's menu (on an iPhone, Safari's share menu).
It needs the network, like the page. Left open, it takes a new version when one comes back to it, but never under an open form.

Who may do what comes from the chats, the highest role winning; leaving a chat ends its role within
5 minutes.

| | User: team chat | Trainer: trainer chat | Admin: admin chat, or `OWNER_TELEGRAM_ID` |
|---|---|---|---|
| Overview, calendar, attendance (the team's and their own), quiz questions | yes | yes | yes, with the health |
| Quiz changes | proposes, sees their own requests | applies, reviews all requests | same |
| Trainings, settings of the seasons and of what the bot posts | no | yes | yes |
| Technical settings: AI, data retention, shared calendar link | no | no | yes |

A [guest](#guest-link) sees what a trainer sees, and saves nothing; having no attendance, only the team's.

The trainer chat has to be a group of its own: membership is per group, so as a topic of the team
chat it would make everyone a trainer. `npm run panel:mock-telegram` shows each role
([development](development.md#admin-panel)).

### Guest link

To show the panel to someone outside the team, without a Telegram login: set `PANEL_GUEST_KEY` to the output of
`openssl rand -hex 32`, redeploy, and send them `<PANEL_URL>/auth/guest?key=<the key>`. They see what a
trainer sees, the names of who asked for quiz changes included, and can try every edit, but saving is refused. Of a
tournament's players they see how many, not who, and they do not see who applies.

Whoever has the link gets in, so treat it as a password. It opens the panel for 7 days in that browser, then it has to
be opened again. A new key ends the access of every guest at once, an empty one closes the link. A team member who
opens it keeps their own role.

## Shared calendar

Optional. The bot keeps the trainings of the next 8 weeks, extra ones after that, and the tournaments in a Nextcloud
calendar, which people subscribe to with its public link. One way: a change on the panel, by command or in the
settings is in the calendar within 5 minutes; a change made to the bot's events in Nextcloud does not come back.

1. Best with a Nextcloud user for the bot alone: share the calendar with them, **can edit**. An app password opens
   the whole account it belongs to.
2. As that user, **Personal settings > Security**: create an app password, without access to the files, for
   `CALENDAR_PASSWORD`. Their user name is `CALENDAR_USER`.
3. In the Calendar app, edit the calendar and copy its internal link, for `CALENDAR_URL`
   (`https://<nextcloud>/remote.php/dav/calendars/<user>/<calendar>/`). The public link is read-only.
4. Optional: share the calendar by link and paste that public link in the panel's Settings. The panel's Calendar
   page then links to it, guests included.

- Only the bot's own events are touched (their UID starts with `dot-`). One deleted by hand comes back; delete by
  hand those it replaces, such as a tournament someone typed in before.
- A training with a title (a test match instead) has it as the event's title. Cancelled training: its event stays, marked as cancelled, its reason as description if given. Tournament not accepted, cancelled or deleted: its event goes.
- An event has its place, with the map link in its description when there is one. A training also tells when throwing starts;
  it shows as 2 hours long, the panel only has its start. A tournament: division, format, surface, level, website,
  time plan and the link to its panel page, those that are filled in.
- An event's category is `Training` or `Tournament`, for a website that shows only one of them.
- Anyone with the calendar's link reads it, so an event holds no person, count, status, deadline, fee, note or group link
  ([ADR DOT-014](../ADR.md#dot-014-admin-panel-architecture)).
- One calendar per bot: a second bot on the same one, a local run included, would undo the first one's events.
- When it cannot be updated for 3 runs, the admin chat is told once, and the bot keeps trying.

## Release

Feature pull requests leave the version alone. To release, open a pull request of its own with
`npm run release -- patch|minor|major` ([ADR DOT-016](../ADR.md#dot-016-versions-are-released-in-a-pull-request-of-their-own)).
Once merged, tag `main`: `git fetch && git tag vX.Y.Z origin/main && git push origin vX.Y.Z`.
`/status` shows the version.
