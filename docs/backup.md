# Backup and restore

Dokploy copies the bot's volume to an S3 bucket every night. Button and field names below are those of Dokploy v0.31.8.

`<app>` is the App Name Dokploy gave the compose service. It starts the name of the volume, `<app>_dot_data`:
`docker volume ls` on the host lists it.

## What is saved

| | Where | In the volume backup |
|---|---|---|
| Trainings, attendance, tournaments, tactics, quiz, settings, panel members, audit log | `/data/dot.db` | yes |
| Pictures and videos of the tactics | `/data/tactics/` | yes |
| Ollama model | `ollama_data` volume | no, `ollama-setup` pulls it again |
| Environment variables: bot token, chat ids, panel and calendar secrets | Dokploy, **Environment** tab | **no** |

Keep a copy of the environment variables in a password manager, updated when one changes: without them a restored
database has no bot to run it.

What was written since the last backup is lost by a restore: up to a day.

## Create the backup

1. Once per Dokploy: **S3 Destinations**, add the bucket.
2. Deploy the service once, so that its volume exists.
3. Open the compose service, tab **Volume Backups**, and create one:

   | Field | Value | Why |
   |---|---|---|
   | Task Name | `dot-db` | |
   | Schedule | `30 3 * * *` | Each night. Read in the time zone of the Dokploy container, UTC by default: 04:30 in Brussels in winter, 05:30 in summer |
   | Destination | the S3 destination | |
   | Service Name | `frisbee-bot` | The container stopped during the copy |
   | Volumes | `<app>_dot_data` | Not `ollama_data` |
   | Backup Prefix | `dot` | Folder in the bucket |
   | Keep Latest Backups | `14` | Backups keep rows the purge deleted, so they stay few ([ADR DOT-012](../ADR.md#dot-012-retention-of-training-rows)) |
   | Turn Off Container During Backup | on | SQLite copied while it writes can be corrupt. The bot is away for a few seconds |
   | Enabled | on | |

4. Press ▶ (**Run Manual Volume Backup**), then open the logs with the clipboard button next to it. They must list `./dot.db` and
   `./tactics/`, and say `Upload to S3 done ✅`.
5. To hear of a failed backup: **Notifications**, add or edit one, and switch **Volume Backup** on.

The files are in the bucket under `dot/<app>_frisbee-bot/`, named `<app>_dot_data-<UTC time>.tar`.

## Restore over the running bot

This **deletes the current volume** and replaces it with the backup.

1. If the current data can still be read, run a manual backup first (▶), to be able to come back. It counts in the 14 kept: the oldest one goes.
2. Menu **Docker**, container `frisbee-bot`, **⋯**, **Remove Container**. The service's **Stop** button is not enough: Dokploy refuses to
   restore while a container uses the volume, even a stopped one. The data is in the volume, not in the container.
3. Compose service, tab **Volume Backups**, **Restore Volume Backup**:
   - **Destination**: the S3 destination
   - **Search Backup Files**: open `dot/`, then `<app>_frisbee-bot/`, and pick the `.tar` of the wanted day
   - **Volume Name**: `<app>_dot_data`, exactly. Another name restores into another volume, which the bot does not read
4. **Restore**, and wait for `Volume restore completed ✅` in the logs.
5. Tab **General**, **Deploy**: it creates the container again. A backup of an older version is fine, the start applies the missing
   migrations. A backup of a newer version than the one deployed is not.
6. [Check it](#check-a-restore).

Do not merge into `main` between steps 2 and 5: the push redeploys the bot, and its container uses the volume again.

## Restore on a new server

1. Make sure the old bot is stopped: two bots cannot poll Telegram with the same token.
2. In Dokploy, add the S3 destination, create the compose service ([deployment](setup.md#deployment)) and fill in its environment variables. Do not deploy yet.
3. **Volume Backups**, **Restore Volume Backup**, as above. The file is under the old `<app>`, the **Volume Name** takes the **new** one:
   `<new app>_dot_data`.
4. Deploy, then [check it](#check-a-restore).
5. [Create the backup](#create-the-backup) again: the new service has none.

## Check a restore

- `/health` in the admin chat: Telegram and the database are `ok`
- On the panel: the latest tournaments are there, and the tactics show their pictures

## Try a restore without touching the bot

Worth doing once in a while. Restore as above, but skip removing the container and give a **Volume Name** that does not exist, such as
`dot_restore_test`. Then, on the host:

```bash
docker run --rm -v dot_restore_test:/data alpine sh -c \
  'apk add -q sqlite && ls /data /data/tactics && sqlite3 /data/dot.db "PRAGMA integrity_check; SELECT count(*) FROM Tournament"'
docker volume rm dot_restore_test
```

It must print the files, `ok`, and the number of tournaments.
