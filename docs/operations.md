# Operations

## Health

Port 3004. Each dependency is `ok`, `disabled` or `down`; probes time out after 5 s.

- `GET /health`: 503 only when Telegram is down (MTProto and Ollama are optional). Used by the
  compose healthcheck. Body: `status`, then `checks.telegram|mtproto|ollama` with `status`,
  `responseTimeMs`, `error`.
- `GET /health/telegram`, `/health/mtproto`, `/health/ollama`: one dependency, 503 when it is
  not `ok` (Ollama disabled included).

MTProto status is the connection state; a request that finds the connection dead reconnects and
retries once. Uptime Kuma monitors `http://frisbee-bot:3004/health` and `/health/ollama` every 60 s.

## Troubleshooting

**Bot exits right after starting:** the log names every invalid variable; "Telegram polling
stopped" means a wrong token or another instance polling with it.

**Messages not sent:** chat ids correct (negative for groups), bot a member (admin in a channel).
Failed scheduled posts are reported in the admin chat.

**No attendance reminder or cancellation notice:** `/status` (MTProto up? checks armed?), the
startup log (an error per chat the MTProto account cannot see), `/attendance` (announcement
found? count?).

**LLM posts look like templates:** `OLLAMA_ENABLED=true`, `/health/ollama` ok,
`docker logs frisbee-ollama`. Templates are the fallback when the LLM fails or is too slow.
