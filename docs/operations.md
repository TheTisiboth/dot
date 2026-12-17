# Operations

## Health

Port 3004. Each dependency is `ok`, `disabled` or `down`; probes time out after 5 s.

- `GET /health`: 503 only when Telegram or the database is down (MTProto and Ollama are optional).
  Used by the compose healthcheck.
- `GET /health/telegram`, `/health/database`, `/health/reactions` (the bot is an admin of the team chat),
  `/health/mtproto`, `/health/ollama`: one dependency, 503 when it is not `ok` (Ollama disabled included).
- `/health` in the admin chat: each dependency with its response time and error. The HTTP answers need no
  session, so their body says only `ok` or `down`.

MTProto status is the connection state; a request that finds the connection dead reconnects and
retries once. Uptime Kuma monitors `http://frisbee-bot:3004/health` and `/health/ollama` every 60 s.

## Database

The SQLite file lives on the `dot_data` volume, at `/data/dot.db` in the container. To read its rows,
copy it out and open it locally:

```bash
docker cp frisbee-bot:/data/dot.db ./dot-copy.db
npx prisma studio --url "file://$PWD/dot-copy.db"   # or sqlite3 dot-copy.db
```

## Storage comparison

While MTProto and the database both hold the history (epic #177), each read of it goes to the store
`DATABASE_PRIMARY` names. Commands and the panel read that store alone, so with the database primary they
answer while MTProto is down. What the bot decides on is checked against the other store: the quiz at each
pick (the asked ids, counted per question) and at the startup re-arm (the latest poll, its question,
answered or not); the training posts at each attendance check and re-arm (whether the reminder or the
cancellation notice went out, the 👍 count). The announcement of a training is looked up in the database
first, whichever store is primary, and compared only when it is not there: the chat search finds one by its
date, so it would mix up two trainings announced close together. Right after the first deploy, a
training announced by the previous version shows one mismatch: its posts are not in the database. Expected 👍
count differences, not bugs: reactions made before the bot became an admin of the team chat, a reaction
landing seconds before a check, an outage over 24h (Telegram drops the updates it kept). Every comparison is
logged (`Shadow check, …: … matches …`); a mismatch is also sent to the admin chat. A failed or slow (over
60s) check is logged and never affects the quiz. `/status` shows which store is read.

## Training purge

At startup and each Monday 04:30, the log says how many training rows went past their `TRAINING_RETENTION_DAYS`: `🧹 Training
rows purged: N`, or `🧹 Training purge off, dry run: N rows would be deleted` while `TRAINING_PURGE_ENABLED`
is off. A failed run is logged; the next one deletes what it left.

## Attendance history

Each training gets one `TrainingAttendance` row 3h after it started, so a late 👍 counts (👍 count,
players needed, outcome: low attendance when the 👍 are below the players needed, cancelled when an admin
cancelled it, else held). A run each hour and at startup writes them; the purge never deletes them. The
startup run records before purging. While the table is empty (first deploy), the run first reads the whole
team chat through MTProto, back to the bot's first announcement: `Attendance history imported from the
chats: N trainings`. Old trainings are read with today's schedule and today's minimum players. A failed
import is logged and records nothing; the next run retries it.

The panel's Stats page shows them for everyone or, with **Just me**, whether you were in: your 👍 on each stored
announcement. The rows hold counts only, so this goes back as far as the reactions do: to the bot's first database
release, and at most `TRAINING_RETENTION_DAYS` while the purge is on. Older trainings show as "No data".

`/attendance_backfill` in the admin chat fills the trainings from before that release, once: it finds their announcements
in the team chat and reads who gave 👍 through MTProto, about a second each. It goes back `TRAINING_RETENTION_DAYS`, posts
nothing and leaves the recorded counts as they are. Its reply counts those that failed (sent again, it tries only these)
and those whose announcement is no longer in the chat.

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

**No attendance reminder or cancellation notice:** `/status` (MTProto up? checks armed?), the
startup log (an error per chat the MTProto account cannot see), `/attendance` (announcement
found? count?).

**Panel shows "Something went wrong" on every page:** a log line `call from <origin> refused` means
`PANEL_URL` is not the address the browser uses; set it to that origin and redeploy.

**LLM posts look like templates:** `OLLAMA_ENABLED=true`, `/health/ollama` ok,
`docker logs frisbee-ollama`. Templates are the fallback when the LLM fails or is too slow.
