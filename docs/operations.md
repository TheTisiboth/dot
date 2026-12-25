# Operations

## Health

Port 3004. Each dependency is `ok`, `disabled` or `down`; probes time out after 5 s.

- `GET /health`: 503 only when Telegram or the database is down (the rest is optional).
  Used by the compose healthcheck.
- `GET /health/telegram`, `/health/database`, `/health/reactions` (the bot is an admin of the team chat),
  `/health/ollama`: one dependency, 503 when it is not `ok` (Ollama disabled included).
- `/health` in the admin chat: each dependency with its response time and error. The HTTP answers need no
  session, so their body says only `ok` or `down`.

Uptime Kuma monitors `http://frisbee-bot:3004/health` and `/health/ollama` every 60 s.

## Database

The SQLite file lives on the `dot_data` volume, at `/data/dot.db` in the container. To read its rows,
copy it out and open it locally:

```bash
docker cp frisbee-bot:/data/dot.db ./dot-copy.db
npx prisma studio --url "file://$PWD/dot-copy.db"   # or sqlite3 dot-copy.db
```

Its nightly backup, and how to restore it: [Backup and restore](backup.md).

## Tactic files

The pictures and videos uploaded for the tactics are in `tactics/` next to the database, `/data/tactics` in the
container: a backup needs that folder too, the database only holds their names. Once a week and at startup, those no
tactic shows for over a day are deleted: `🧹 Tactic files no longer used, deleted: N`.

An upload that stops midway on a slow connection may be the proxy's time limit for one request, not the bot's.

## Training purge

At startup and each Monday 04:30, the log says how many training rows went past their retention (Settings, Data
retention, on the panel): `🧹 Training rows purged: N`, or `🧹 Training purge off, dry run: N rows would be deleted`
while "Delete them after that" is off. A failed run is logged; the next one deletes what it left.

## Attendance history

Each training gets one `TrainingAttendance` row 3h after it started, so a late 👍 counts (👍 count,
players needed, outcome: low attendance when the 👍 are below the players needed, cancelled when an admin
cancelled it, else held). A run each hour and at startup writes them; the purge never deletes them. The
startup run records before purging. A failed run is logged and records nothing; the next one catches up.

The panel's Stats page shows them for everyone or, with **Just me**, whether you were in: your 👍 on each stored
announcement. The rows hold counts only, so this goes back as far as the reactions do: to the bot's first database
release, and at most the retention while the purge is on. Older trainings show as "No data".

## Panel audit log

Each change made from the admin panel (announce, cancel, move, undo, settings, quiz edits and approvals) adds one
`AuditEntry` row: when, who (Telegram id and name), the procedure, and the state before and after as
JSON. The rows are kept; there are only as many as changes.

```bash
sqlite3 dot-copy.db "SELECT at, name, action FROM AuditEntry ORDER BY at DESC LIMIT 20"
```

## Troubleshooting

**Bot exits right after starting:** the log names every invalid variable; "Telegram polling
stopped" means a wrong token or another instance polling with it; a Prisma error means the
database could not be migrated, seeded or opened (is `/data` on the volume, writable by `node`?).

**Messages not sent:** chat ids correct (negative for groups), bot a member (admin in a channel).
Failed scheduled posts are reported in the admin chat.

**Nothing posted for trainings, tournaments, tactics or the quiz:** its switch on in the panel's Settings, and for
trainings no break over those days?

**No attendance reminder or cancellation notice:** `/status` (checks armed?), `/health` (reactions
`ok`: is the bot an admin of the team chat?), `/attendance` (announcement found? count?).

**Panel shows "Something went wrong" on every page:** a log line `call from <origin> refused` means
`PANEL_URL` is not the address the browser uses; set it to that origin and redeploy.

**LLM posts look like templates:** "Let AI write the messages" on in the panel's Settings, `/health/ollama` ok,
`docker logs frisbee-ollama`. Templates are the fallback when the LLM fails or is too slow.
