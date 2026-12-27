# Architecture

The [hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/) (ports and
adapters), one hexagon per feature; everything that touches the outside world is an adapter.
Rules: [DOT-001](../ADR.md).

## Project structure

```
src/
├── main.ts              # Entry point: config, real clients, process signals
├── seed.ts              # Entry point: the quiz bank's fixture into an empty database; `--dev` adds sample rows
├── app.ts               # Composition root: wires adapters to ports, start, stop
├── config/              # One zod schema over env, readEnv; the team settings schema (zod only), read through `Settings` at each decision
├── training/            # Training hexagon
│   ├── domain/          # Training calendar, overrides, extra trainings, attendance records, posts and skip rules, attendance checks, markers, templates, LLM prompts, retention
│   ├── application/     # Announcer, attendance checks, overrides (cancel, move, undo), extra trainings, attendance history, next training status, LLM messages, previews, purge
│   └── ports.ts         # Messenger, TrainingHistory, OverrideStore, ExtraTrainingStore, AttendanceStore, TextWriter, Timer
├── panel/               # Admin panel hexagon
│   ├── domain/          # Roles (user, trainer, admin), the guest, session lifetime
│   ├── application/     # Panel access: login, the guest link, the roles of each call from the chats, logout; permissions: what each role may do; settings saves
│   └── ports.ts         # IdentityProvider, SessionStore, ChatMembership, AuditLog, SettingsStore
├── quiz/                # Rules quiz hexagon
│   ├── domain/          # Questions, picker, poll and answer formatting, votes, progress over time
│   ├── application/     # Quiz service (post question, post answer), publisher, practice, flags, votes and their recovery, catalog and edits for the panel
│   ├── ports.ts         # Messenger, QuizHistory, QuizBank, Timer, NextTraining (season mode, implemented in app.ts)
│   └── data/            # Question bank fixture, loaded by the seed
├── tournament/          # Tournament hexagon
│   ├── domain/          # Tournaments, who can play them, the headcount, when a deadline needs a reminder, the posts
│   ├── application/     # Add, edit, application status, delete, availability, pickups, live posts, deadline reminders
│   └── ports.ts         # TournamentStore
├── tactic/              # Tactic library hexagon
│   ├── domain/          # A tactic, the files it shows, its link card
│   ├── application/     # Add, edit, delete, clean-up of unused files
│   └── ports.ts         # TacticStore, TacticFiles
├── sharedCalendar/      # Shared calendar hexagon
│   ├── domain/          # An event, its iCalendar file, what changed since it was written
│   ├── application/     # The sync: writes what changed, removes what is gone
│   └── ports.ts         # SharedCalendar
├── adapters/
│   ├── telegram/        # Outbound: sender, polling outage logger, chat membership, votes of older polls, Mini App launch check; inbound: reactions, quiz votes
│   ├── ollama/          # Outbound: LLM writer
│   ├── db/              # Outbound: SQLite through Prisma: quiz bank, its seed, panel edits and change requests, quiz flags, quiz posts, training posts sent, team settings, training overrides, extra trainings, attendance history, tournaments, tactics, panel sessions and members, audit log; client generated in generated/
│   ├── files/           # Outbound: the tactics' uploaded pictures and videos, on disk
│   ├── caldav/          # Outbound: the Nextcloud calendar the bot writes trainings and tournaments to
│   ├── commands/        # Inbound: registry (routing, admin guard, menus, /help), public, training, overrides, quiz, status and health
│   ├── scheduler/       # Inbound: daily cron and retry, check timers
│   ├── oidc/            # Outbound: Log in with Telegram (openid-client)
│   ├── api/             # Inbound: panel routes (/auth, oRPC under /rpc, uploads under /files), one file of procedures per feature, the contract `admin/` imports
│   └── http/            # Inbound: health server on Hono, which also serves the panel routes and files
└── shared/              # Domain-free helpers: chat target, time, formatting, HTML, logger, async, emojis, reports
admin/                   # Admin panel workspace: React SPA, built to admin/dist, served by the bot; imports only the API contract from src/
└── src/                 # Imports go one way, each folder from those above it (DOT-021)
    ├── lib/             # API client, who is signed in, dates, errors
    ├── components/ui/   # Its design system: each component with its Storybook stories (DOT-017)
    ├── features/        # One folder per subject: its components, words and rules
    ├── app/             # Around every page: router, menu, scene, error pages
    └── routes/          # The pages, by address: puts the features together
prisma/                  # Schema and migrations
assets/signals/          # Hand-signal images
```

A feature folder owns its types and declares in `ports.ts` what it needs from outside. `shared/` imports no
feature; features import no I/O library, adapter nor other feature; inbound adapters call use cases and take only
types from `domain/`; adapters import none of each other; only the entry points (`main.ts`, `seed.ts`) and `app.ts` import adapters (lint).
Files are camelCase. Imports across folders go through the `#` alias for `src/` (`#shared/time`), siblings stay `./` (lint), without extension ([DOT-020](../ADR.md)).

```mermaid
flowchart LR

node_main["Entry point<br/>[main.ts]"]
node_app["Composition root<br/>[app.ts]"]

subgraph group_inbound["Inbound adapters"]
  node_commands["commands/"]
  node_scheduler["scheduler/"]
  node_http["http/"]
end

subgraph group_feature["Feature hexagon: training, quiz, tournament, tactic, shared calendar"]
  node_application["Use cases<br/>[application/]"]
  node_domain["Pure decisions<br/>[domain/]"]
  node_ports["Interfaces<br/>[ports.ts]"]
end

subgraph group_outbound["Outbound adapters"]
  node_telegram["telegram/"]
  node_ollama["ollama/"]
  node_db["db/"]
  node_caldav["caldav/"]
  node_files["files/"]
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
class node_telegram,node_ollama,node_db,node_caldav,node_files toneRose
```

## Flows

Generated by [gitdiagram.com](https://gitdiagram.com/thetisiboth/dot): the files each flow goes
through, dashed arrows for an indirect hop (a port, an external service). `shared/` is used by
all of them, so its arrows are left out. A structure change updates this diagram in the same PR
([DOT-011](../ADR.md)).

```mermaid
flowchart TD

subgraph group_core_orchestration["Core orchestration"]
  node_main_entry["Main entrypoint<br/>[main.ts]"]
  node_app_composition["App composition<br/>[app.ts]"]
  node_config_env["Environment config<br/>[env.ts]"]
  node_seed["Seed<br/>[seed.ts]"]
end

subgraph group_training_workflow["Training workflow"]
  node_training_calendar["Training calendar<br/>[calendar.ts]"]
  node_training_messages["Training messages<br/>[messages.ts]"]
  node_training_templates["Templates and prompts<br/>[templates.ts]"]
  node_training_announcer["Training announcer<br/>[announcer.ts]"]
  node_attendance_checks["Attendance checks<br/>[attendance.ts]"]
  node_training_overrides["Training overrides<br/>[overrides.ts]"]
  node_extra_trainings["Extra trainings<br/>[extraTrainings.ts]"]
  node_attendance_history["Attendance history<br/>[attendanceHistory.ts]"]
  node_training_status["Next training status<br/>[status.ts]"]
end

subgraph group_panel["Admin panel"]
  node_panel_access["Panel access<br/>[panel/application/access.ts]"]
  node_panel_permissions["Panel permissions<br/>[panel/application/permissions.ts]"]
  node_panel_routes["Panel routes and API<br/>[api/http.ts]"]
  node_telegram_login["Telegram login<br/>[oidc/telegramLogin.ts]"]
  node_panel_sessions["Sessions<br/>[db/sessions.ts]"]
  node_audit_log["Audit log<br/>[db/auditLog.ts]"]
  node_membership["Chat membership<br/>[telegram/membership.ts]"]
  node_mini_app["Mini App launch<br/>[telegram/miniApp.ts]"]
  node_panel_files["Panel files<br/>[http/staticFiles.ts]"]
  node_link_cards["Link cards<br/>[http/linkCards.ts]"]
  node_panel_spa["Panel SPA<br/>[admin/]"]
end

subgraph group_quiz_workflow["Rules quiz"]
  node_quiz_service["Quiz service<br/>[service.ts]"]
  node_quiz_catalog["Quiz catalog<br/>[catalog.ts]"]
  node_quiz_edits["Quiz edits and requests<br/>[edits.ts]"]
  node_quiz_publisher["Quiz publisher<br/>[publisher.ts]"]
  node_quiz_flag["Quiz flag<br/>[flag.ts]"]
  node_quiz_vote_recovery["Quiz votes recovery<br/>[recoverVotes.ts]"]
  node_quiz_data["Quiz bank fixture"]
end

subgraph group_tournament_workflow["Tournaments"]
  node_tournaments["Tournaments<br/>[tournament/application/tournaments.ts]"]
  node_live_posts["Live posts<br/>[tournament/application/livePosts.ts]"]
  node_tournament_templates["Tournament posts<br/>[tournament/domain/templates.ts]"]
end

subgraph group_tactic_workflow["Tactic library"]
  node_tactics["Tactics<br/>[tactic/application/tactics.ts]"]
end

subgraph group_shared_calendar["Shared calendar"]
  node_calendar_sync["Calendar sync<br/>[sharedCalendar/application/sync.ts]"]
  node_nextcloud_calendar["Nextcloud calendar<br/>[caldav/nextcloudCalendar.ts]"]
end

subgraph group_telegram_adapters["Telegram adapters"]
  node_scheduler["Daily scheduler<br/>[schedule.ts]"]
  node_telegram_sender["Telegram sender<br/>[sender.ts]"]
  node_reactions["Reactions<br/>[reactions.ts]"]
  node_quiz_votes["Quiz votes<br/>[polls.ts]"]
  node_llm_writer["Ollama writer<br/>[llmWriter.ts]"]
  node_quiz_bank["Quiz bank<br/>[quizBank.ts]"]
  node_quiz_changes["Quiz changes and requests<br/>[quizChanges.ts]"]
  node_quiz_posts["Quiz posts<br/>[quizPosts.ts]"]
  node_quiz_flag_rows["Flag rows<br/>[db/quizFlags.ts]"]
  node_sent_posts["Training posts sent<br/>[sentPosts.ts]"]
  node_team_settings["Team settings<br/>[teamSettings.ts]"]
  node_override_rows["Override rows<br/>[trainingOverrides.ts]"]
  node_extra_rows["Extra training rows<br/>[db/extraTrainings.ts]"]
  node_attendance_rows["Attendance rows<br/>[db/attendanceHistory.ts]"]
  node_tournament_rows["Tournament rows<br/>[db/tournaments.ts]"]
  node_tactic_rows["Tactic rows<br/>[db/tactics.ts]"]
  node_tactic_files["Tactic files<br/>[files/tacticFiles.ts]"]
  node_command_registry["Command registry<br/>[registry.ts]"]
  node_command_bundle["Command bundle<br/>[index.ts]"]
  node_training_commands["Training commands<br/>[training.ts]"]
  node_status_commands["Status commands<br/>[status.ts]"]
  node_quiz_commands["Quiz commands<br/>[quiz.ts]"]
  node_override_commands["Override commands<br/>[commands/overrides.ts]"]
  node_quiz_request_commands["Quiz request review<br/>[commands/quizRequests.ts]"]
  node_quiz_flag_buttons["Quiz flag buttons<br/>[commands/quizFlags.ts]"]
  node_tournament_answer_buttons["Tournament answer buttons<br/>[commands/tournamentAnswers.ts]"]
  node_health_server["Health server<br/>[server.ts]"]
end

node_player_actor(("Team player"))
node_monitor_actor(("Monitoring service"))
node_admin_actor(("Team admin"))
node_telegram_oidc["Telegram login (OIDC)"]
node_telegram_service["Telegram service"]
node_ollama_service["Ollama service"]
node_nextcloud_service["Nextcloud"]
node_database["SQLite database"]

node_main_entry -->|"builds app"| node_app_composition
node_main_entry -->|"loads config"| node_config_env
node_app_composition -->|"creates calendar"| node_training_calendar
node_app_composition -->|"wires writer"| node_llm_writer
node_app_composition -->|"wires messages"| node_training_messages
node_app_composition -->|"starts schedule"| node_scheduler
node_app_composition -->|"routes commands"| node_command_registry
node_app_composition -->|"wires announcer"| node_training_announcer
node_app_composition -->|"wires attendance"| node_attendance_checks
node_app_composition -->|"wires quiz"| node_quiz_service
node_scheduler -->|"triggers announcer"| node_training_announcer
node_scheduler -->|"triggers attendance"| node_attendance_checks
node_scheduler -->|"triggers quiz"| node_quiz_service
node_scheduler -->|"triggers weekly purge"| node_sent_posts
node_telegram_service -.->|"pushes reactions"| node_reactions
node_reactions -->|"records 👍"| node_sent_posts
node_telegram_service -.->|"pushes poll votes"| node_quiz_votes
node_quiz_votes -->|"records votes"| node_quiz_posts
node_quiz_commands -->|"recovers votes of older polls"| node_quiz_vote_recovery
node_quiz_vote_recovery -.->|"edits the buttons, gets the poll"| node_quiz_votes
node_quiz_votes -.->|"edits via API"| node_telegram_service
node_quiz_vote_recovery -->|"records votes"| node_quiz_posts
node_training_announcer -->|"uses messages"| node_training_messages
node_training_announcer -->|"tracks attendance"| node_attendance_checks
node_attendance_checks -->|"uses messages"| node_training_messages
node_attendance_checks -->|"uses calendar"| node_training_calendar
node_attendance_checks -->|"reads history, records posts"| node_sent_posts
node_training_announcer -->|"records posts"| node_sent_posts
node_attendance_checks -.->|"sends messages"| node_telegram_sender
node_training_announcer -.->|"sends announcement"| node_telegram_sender
node_training_messages -->|"delegates writing"| node_llm_writer
node_training_messages -->|"uses templates"| node_training_templates
node_llm_writer -->|"calls chat"| node_ollama_service
node_quiz_service -->|"posts question"| node_quiz_publisher
node_quiz_service -.->|"reads bank"| node_quiz_bank
node_app_composition -->|"wires bank"| node_quiz_bank
node_seed -->|"loads fixture"| node_quiz_data
node_seed -->|"seeds"| node_quiz_bank
node_quiz_bank -->|"queries"| node_database
node_quiz_service -->|"reads history, records posts"| node_quiz_posts
node_quiz_posts -->|"queries"| node_database
node_sent_posts -->|"queries"| node_database
node_app_composition -->|"loads settings at start (env seeds an empty database), serves them from memory"| node_team_settings
node_team_settings -->|"queries"| node_database
node_app_composition -->|"loads overrides at start, serves them from memory"| node_override_rows
node_override_rows -->|"queries"| node_database
node_training_calendar -.->|"reads overrides through a getter"| node_override_rows
node_training_overrides -->|"stores change"| node_override_rows
node_app_composition -->|"loads extra trainings at start, serves them from memory"| node_extra_rows
node_extra_rows -->|"queries"| node_database
node_training_calendar -.->|"reads extra trainings through a getter"| node_extra_rows
node_extra_trainings -->|"checks the day is free"| node_training_calendar
node_extra_trainings -->|"stores"| node_extra_rows
node_extra_trainings -.->|"registers the crons anew"| node_scheduler
node_training_overrides -->|"re-arms checks"| node_attendance_checks
node_training_overrides -.->|"replies on announcement"| node_telegram_sender
node_command_bundle -->|"includes overrides"| node_override_commands
node_override_commands -->|"cancels, moves, undoes"| node_training_overrides
node_scheduler -->|"records each hour and at start"| node_attendance_history
node_attendance_history -->|"reads stored posts, writes rows"| node_attendance_rows
node_attendance_rows -->|"queries"| node_database
node_quiz_publisher -.->|"sends quiz"| node_telegram_sender
node_telegram_sender -.->|"writes via API"| node_telegram_service
node_command_bundle -->|"includes training"| node_training_commands
node_command_bundle -->|"includes status"| node_status_commands
node_command_bundle -->|"includes quiz"| node_quiz_commands
node_training_commands -->|"uses registry"| node_command_registry
node_health_server -->|"probes Telegram"| node_telegram_service
node_health_server -->|"probes database"| node_database
node_health_server -.->|"probes Ollama"| node_ollama_service
node_monitor_actor -.->|"probes health"| node_health_server
node_admin_actor -.->|"signs in, calls the API"| node_health_server
node_health_server -->|"serves /auth, /rpc and /files"| node_panel_routes
node_health_server -->|"serves any other path"| node_panel_files
node_panel_files -->|"admin/dist, index.html for deep links"| node_panel_spa
node_panel_files -->|"head tags of a deep link"| node_link_cards
node_link_cards -->|"a tournament's public details"| node_tournaments
node_link_cards -->|"a tactic's title, side, mode, summary and cover"| node_tactics
node_link_cards -->|"a question, without its answer"| node_quiz_catalog
node_panel_spa -.->|"calls through the contract"| node_panel_routes
node_panel_routes -->|"overview"| node_training_status
node_status_commands -->|"/status"| node_training_status
node_status_commands -->|"/health"| node_health_server
node_training_status -->|"reads count and checks"| node_attendance_checks
node_panel_routes -->|"logs in, who is calling"| node_panel_access
node_panel_routes -->|"asks what they may do"| node_panel_permissions
node_panel_access -->|"code flow with PKCE"| node_telegram_login
node_telegram_login -.->|"discovery, token"| node_telegram_oidc
node_panel_access -->|"inside Telegram: who opened the Mini App"| node_mini_app
node_panel_access -->|"stores sessions"| node_panel_sessions
node_panel_sessions -->|"queries"| node_database
node_panel_routes -->|"cancel, move, undo"| node_training_overrides
node_panel_routes -->|"announces now"| node_training_announcer
node_panel_routes -->|"announcements and counts"| node_attendance_checks
node_panel_routes -->|"usual time and place, add"| node_extra_trainings
node_panel_routes -->|"attendance per year"| node_attendance_history
node_panel_routes -->|"tournaments and who can play"| node_tournaments
node_tournaments -->|"reads, stores"| node_tournament_rows
node_tournaments -->|"formats posts"| node_tournament_templates
node_tournaments -.->|"posts a new one, deadline reminders"| node_telegram_sender
node_tournaments -->|"what changed"| node_live_posts
node_live_posts -->|"reads what is stored"| node_tournament_rows
node_live_posts -->|"formats posts"| node_tournament_templates
node_live_posts -.->|"rewrites the post"| node_telegram_sender
node_app_composition -->|"puts the answer buttons under a live post"| node_tournament_answer_buttons
node_tournament_answer_buttons -->|"uses registry"| node_command_registry
node_tournament_answer_buttons -->|"answers"| node_tournaments
node_scheduler -->|"checks deadlines daily"| node_tournaments
node_tournaments -->|"records each change, not the answers"| node_audit_log
node_tournament_rows -->|"queries"| node_database
node_panel_routes -->|"tactic library"| node_tactics
node_panel_routes -->|"uploads, serves"| node_tactic_files
node_tactics -->|"reads, stores"| node_tactic_rows
node_tactics -->|"checks, clears unused"| node_tactic_files
node_tactics -->|"records each change"| node_audit_log
node_tactics -->|"posts, pins, unpins"| node_telegram_sender
node_tactic_rows -->|"queries"| node_database
node_scheduler -->|"clears unused files weekly and at start, posts missing ones daily"| node_tactics
node_scheduler -->|"every 5 minutes and at start"| node_calendar_sync
node_calendar_sync -.->|"trainings ahead"| node_training_status
node_calendar_sync -.->|"tournaments, but those not played"| node_tournaments
node_calendar_sync -.->|"writes what changed"| node_nextcloud_calendar
node_nextcloud_calendar -.->|"CalDAV"| node_nextcloud_service
node_panel_routes -->|"trainings of a month"| node_training_status
node_panel_routes -->|"quiz bank, history, progress"| node_quiz_catalog
node_quiz_catalog -->|"questions"| node_quiz_bank
node_quiz_catalog -->|"times asked, votes"| node_quiz_posts
node_quiz_catalog -->|"flags"| node_quiz_flag_rows
node_app_composition -->|"puts the flag button under each poll"| node_quiz_flag_buttons
node_quiz_flag_buttons -->|"uses registry"| node_command_registry
node_quiz_flag_buttons -->|"flags a question"| node_quiz_flag
node_quiz_flag -->|"checks the question"| node_quiz_bank
node_quiz_flag -->|"records, removes"| node_quiz_flag_rows
node_panel_routes -->|"removes one's own flag"| node_quiz_flag
node_quiz_flag_rows -->|"queries"| node_database
node_panel_routes -->|"edit, archive, review"| node_quiz_edits
node_quiz_request_commands -->|"approve, reject"| node_quiz_edits
node_quiz_edits -->|"applies, requests"| node_quiz_changes
node_quiz_changes -->|"queries"| node_database
node_quiz_edits -->|"records each change"| node_audit_log
node_quiz_edits -.->|"tells the trainer chat and the owner of a request"| node_quiz_request_commands
node_quiz_request_commands -->|"sends the request"| node_telegram_sender
node_panel_routes -->|"records each write"| node_audit_log
node_audit_log -->|"queries"| node_database
node_panel_access -->|"asks which chats the user is in (cached 5 min)"| node_membership
node_membership -.->|"getChatMember"| node_telegram_service
node_app_composition -->|"wires panel when PANEL_URL is set"| node_panel_routes
node_player_actor -.->|"reacts thumbs-up"| node_telegram_service

click node_main_entry "https://github.com/thetisiboth/dot/blob/main/src/main.ts"
click node_app_composition "https://github.com/thetisiboth/dot/blob/main/src/app.ts"
click node_config_env "https://github.com/thetisiboth/dot/blob/main/src/config/env.ts"
click node_training_calendar "https://github.com/thetisiboth/dot/blob/main/src/training/domain/calendar.ts"
click node_training_messages "https://github.com/thetisiboth/dot/blob/main/src/training/application/messages.ts"
click node_training_templates "https://github.com/thetisiboth/dot/blob/main/src/training/domain/templates.ts"
click node_training_announcer "https://github.com/thetisiboth/dot/blob/main/src/training/application/announcer.ts"
click node_attendance_checks "https://github.com/thetisiboth/dot/blob/main/src/training/application/attendance.ts"
click node_quiz_service "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/service.ts"
click node_quiz_publisher "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/publisher.ts"
click node_quiz_data "https://github.com/thetisiboth/dot/tree/main/src/quiz/data"
click node_scheduler "https://github.com/thetisiboth/dot/blob/main/src/adapters/scheduler/schedule.ts"
click node_telegram_sender "https://github.com/thetisiboth/dot/blob/main/src/adapters/telegram/sender.ts"
click node_llm_writer "https://github.com/thetisiboth/dot/blob/main/src/adapters/ollama/llmWriter.ts"
click node_command_registry "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/registry.ts"
click node_command_bundle "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/index.ts"
click node_training_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/training.ts"
click node_status_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/status.ts"
click node_quiz_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/quiz.ts"
click node_health_server "https://github.com/thetisiboth/dot/blob/main/src/adapters/http/server.ts"
click node_seed "https://github.com/thetisiboth/dot/blob/main/src/seed.ts"
click node_quiz_bank "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/quizBank.ts"
click node_quiz_changes "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/quizChanges.ts"
click node_quiz_posts "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/quizPosts.ts"
click node_quiz_flag "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/flag.ts"
click node_quiz_vote_recovery "https://github.com/thetisiboth/dot/blob/main/src/quiz/application/recoverVotes.ts"
click node_quiz_flag_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/quizFlags.ts"
click node_quiz_flag_buttons "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/quizFlags.ts"
click node_sent_posts "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/sentPosts.ts"
click node_team_settings "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/teamSettings.ts"
click node_attendance_history "https://github.com/thetisiboth/dot/blob/main/src/training/application/attendanceHistory.ts"
click node_attendance_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/attendanceHistory.ts"
click node_tournaments "https://github.com/thetisiboth/dot/blob/main/src/tournament/application/tournaments.ts"
click node_live_posts "https://github.com/thetisiboth/dot/blob/main/src/tournament/application/livePosts.ts"
click node_tournament_answer_buttons "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/tournamentAnswers.ts"
click node_tournament_templates "https://github.com/thetisiboth/dot/blob/main/src/tournament/domain/templates.ts"
click node_tactics "https://github.com/thetisiboth/dot/blob/main/src/tactic/application/tactics.ts"
click node_tactic_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/tactics.ts"
click node_tactic_files "https://github.com/thetisiboth/dot/blob/main/src/adapters/files/tacticFiles.ts"
click node_calendar_sync "https://github.com/thetisiboth/dot/blob/main/src/sharedCalendar/application/sync.ts"
click node_nextcloud_calendar "https://github.com/thetisiboth/dot/blob/main/src/adapters/caldav/nextcloudCalendar.ts"
click node_tournament_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/tournaments.ts"
click node_override_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/trainingOverrides.ts"
click node_extra_rows "https://github.com/thetisiboth/dot/blob/main/src/adapters/db/extraTrainings.ts"
click node_override_commands "https://github.com/thetisiboth/dot/blob/main/src/adapters/commands/overrides.ts"
click node_training_overrides "https://github.com/thetisiboth/dot/blob/main/src/training/application/overrides.ts"
click node_extra_trainings "https://github.com/thetisiboth/dot/blob/main/src/training/application/extraTrainings.ts"
click node_reactions "https://github.com/thetisiboth/dot/blob/main/src/adapters/telegram/reactions.ts"
click node_quiz_votes "https://github.com/thetisiboth/dot/blob/main/src/adapters/telegram/polls.ts"

classDef toneNeutral fill:#f8fafc,stroke:#334155,stroke-width:1.5px,color:#0f172a
classDef toneBlue fill:#dbeafe,stroke:#2563eb,stroke-width:1.5px,color:#172554
classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
classDef toneMint fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
classDef toneRose fill:#ffe4e6,stroke:#e11d48,stroke-width:1.5px,color:#881337
classDef toneIndigo fill:#e0e7ff,stroke:#4f46e5,stroke-width:1.5px,color:#312e81
classDef toneTeal fill:#ccfbf1,stroke:#0f766e,stroke-width:1.5px,color:#134e4a
class node_main_entry,node_app_composition,node_config_env,node_seed toneBlue
class node_training_calendar,node_training_messages,node_training_templates,node_training_announcer,node_attendance_checks,node_training_overrides,node_extra_trainings,node_attendance_history,node_training_status toneAmber
class node_quiz_service,node_quiz_catalog,node_quiz_edits,node_quiz_publisher,node_quiz_flag,node_quiz_vote_recovery,node_quiz_data toneMint
class node_tournaments,node_live_posts,node_tournament_templates,node_tactics,node_calendar_sync toneMint
class node_panel_access toneTeal
class node_panel_permissions toneTeal
class node_panel_routes,node_telegram_login,node_mini_app,node_panel_sessions,node_audit_log,node_membership,node_panel_files,node_link_cards toneRose
class node_panel_spa toneTeal
class node_scheduler,node_telegram_sender,node_llm_writer,node_quiz_bank,node_quiz_changes,node_quiz_posts,node_quiz_flag_rows,node_sent_posts,node_team_settings,node_override_rows,node_extra_rows,node_attendance_rows,node_tournament_rows,node_tactic_rows,node_tactic_files,node_override_commands,node_quiz_request_commands,node_quiz_flag_buttons,node_tournament_answer_buttons,node_reactions,node_quiz_votes,node_command_registry,node_command_bundle,node_training_commands,node_status_commands,node_quiz_commands,node_health_server,node_nextcloud_calendar toneRose
class node_player_actor,node_monitor_actor,node_admin_actor,node_telegram_oidc,node_telegram_service,node_ollama_service,node_nextcloud_service,node_database toneIndigo
```
