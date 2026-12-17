# Changelog

All notable changes to the Hytale Server Manager will be documented in this file.

## [Unreleased]

### Hytale 0.8.0

Checked against the 0.8.0 patch notes and the 0.8.0 `HytaleServer.jar`
(`--help`, command registry, config classes). Start options are unchanged.

- **KyuubiSoft API 2.1.2:** the manifest declared `ServerVersion` `0.7.0`,
  which a 0.8.0 server reports as incompatible. It now targets
  `>=0.7.0 <0.9.0`; built against 0.8.0, no removed API was used.
- **Automatic updates:** 0.8.0 only auto-applies updates when the server runs
  from a launcher `start.sh`. The container now starts the server through
  `/opt/hytale/start.sh` and the start script carries the launcher version
  line, so `Update.AutoApplyMode` (WhenEmpty/Scheduled) works again and
  `/update setup` leaves the script in place.
- **Mods from CurseForge:** installs and the update check only take files
  tagged for the server's `major.minor` game version (like the game's own mod
  browser since 0.8.0). Without a known server version every file counts as
  before; a specific file can still be picked by hand.
- **Transport:** quiche is the default; `--transport QUIC` (Netty) is
  deprecated and removed in 0.9.0. The settings page and the start script warn
  about it.
- **Backups:** new worlds use RocksDB storage. A panel backup of a running
  server with RocksDB worlds now warns that the native backup gives a
  consistent copy, and explains a tar failure caused by RocksDB writing.
- **Config checks:** `Scheduler.MaxThreads` and the `WorkPool` section are
  validated; values the server would replace give a warning, as do the
  removed `*PriorityConcurrency` generator settings. A world whose
  `Migration` chunk storage uses RocksDb (refused by 0.8.0) is reported as an
  error, `Migration` alone as deprecated.
- **Commands:** `/workpool` is known (admin tier); the command reference lists
  `/update setup`, `/workpool` and `/instances migrate`.
- **Docs:** ARM64 Netty fallback, `_hytale._udp` SRV record, RocksDB WAL size.

## [3.0.0] - 2026-10-29 - Security, Hytale 0.7, multiple servers, KyuubiSoft API 2.1, new interface & operator features

Everything since `3.0.0-alpha`. A first 3.0.0 entry was written on 2026-06-01
but never tagged or released; its changes are part of this release and listed
at the end of this section under **Earlier in 3.0.0**.

### Security hotfix

Closes several ways for non-admin panel users (and in one case any player) to
gain admin rights, read panel secrets or lose data. Read **Breaking changes and
upgrade notes** below before updating.

**Console and automation**
- Commands containing line breaks or other control characters (C0, DEL, C1,
  U+2028/U+2029) are rejected centrally before anything reaches the game
  server's stdin, after every placeholder substitution. Previously a second
  line bypassed the command whitelist and the admin gate (`/say hi` followed by
  `/op add …`), and a Ctrl-C byte could shut the server down. Covers the
  console (REST and WebSocket), scheduler, quick commands, event actions and
  kick/ban reasons.
- Scheduled commands, quick commands and event actions pass the same check as
  the console: the command whitelist plus `console.execute` /
  `console.execute.admin` on the target server — when saving (saving user) and
  when firing (the user who saved the entry, with their current rights).
  `scheduler.edit` alone can no longer schedule `/op`, `/stop` or `/ban`.
- Event action placeholders are normalised: name fields (`{player}`,
  `{username}`, …) must be valid player names, otherwise the action is skipped
  and audited. A crafted username on a failed login can no longer inject
  commands. Event patterns are limited to known event names or `category.*`.
- `/auth` (all subcommands) and `/save-off` now require the admin level, so
  operators can no longer sign the server out of Hytale or silently turn off
  world saving.
- Player names in the ban list endpoints are validated; kick/ban reasons,
  AutoMod details, Discord relay messages and announcements are single-line.
- API keys can no longer exceed their scopes on the command paths: the HTTP
  console checks the command tier against both the key's scopes and its
  owner's role, WebSocket tickets requested with a key require the key itself
  to hold `console.view` or `players.view` and carry its scopes to the socket,
  and `POST /api/players/bulk` goes through the regular permission gate
  (key scopes and per-server roles included).

**Files and archives**
- World archive imports and per-world restores are validated before
  extraction: archives with symlinks, hardlinks, device/FIFO entries, absolute
  paths or `..` components are rejected, and extraction runs in a private
  staging folder that is re-checked before it is merged. A crafted world
  archive could previously plant links that exposed the panel's JWT secret and
  user database. `Assets.zip` goes through the same checks.
- The file manager resolves symlinks for every operation and re-applies the
  root boundary and deny list to the real location (`PATH_SYMLINK_ESCAPE`,
  `PATH_SYMLINK`). The same real-path check covers world config files, server
  config files and backup download/restore/delete.
- CurseForge (CFWidget) tracking only accepts plain `.jar`/`.zip` names inside
  the mods folder; invalid stored entries are dropped on load. A crafted entry
  could previously delete arbitrary files such as `panel.sqlite`, `users.json`
  or `setup-config.json`. Stored names from CurseForge, Modtale and StackMart
  are reduced to bare names before any delete, and mod store updates sanitise
  the download name like installs do.

**Accounts and setup**
- `users.json` is no longer replaced by a file containing only the `.env`
  admin when it cannot be read. Only a missing file is created; a corrupt file
  fails requests with HTTP 500, is left untouched and a one-time
  `users.json.corrupt-<timestamp>` copy is kept.
- All `users.json` writers (users, 2FA, SSO, setup wizard, env migration,
  recovery CLI) write atomically (temp file, fsync, rename) and are
  serialised, so parallel logins and edits no longer lose updates. A TOTP or
  backup code submitted twice in parallel is accepted only once; 2FA fails
  closed when the user store is unreadable.
- `--allow-op` is no longer enabled by the setup wizard, the default config or
  the env migration. It lets any player give themselves full admin rights with
  `/op self`; admins are made from the console with `/op add <name>`, which
  works without the flag. Existing settings are kept, but while the flag is on
  the panel shows a warning banner, a warning in Settings and `[WARN]` lines in
  the server start log.

**Servers**
- Deleting a server no longer removes the compose-stack game container or
  unrelated containers: registry checks (compose, default and last server are
  not deletable) run before any Docker call, and only containers carrying the
  panel's ownership labels for that server id are removed (409
  `CONTAINER_NOT_MANAGED` otherwise; `?keepContainer=true` drops only the
  registry entry). Container names are always generated by the panel.
- Multiserver is behind the `MULTISERVER_ENABLED` flag (default off) until
  every page is server-aware: creating servers and moving the default away
  from the compose server are refused with 403 `MULTISERVER_DISABLED`, and the
  server picker is hidden. Existing extra servers stay listed and deletable.

**Web**
- Mod changelogs from CurseForge, Modtale and GitHub releases are sanitised in
  the backend (dependency-free allowlist sanitizer) and again in the browser
  with a stricter DOMPurify policy (no class/style/id/event attributes,
  http(s)-only links and images, links forced to noopener/noreferrer). The
  `vue/no-v-html` lint rule is an error again.
- The web map is no longer served unauthenticated on the panel origin. It
  requires `players.view` and a short-lived, revocable web map session; every
  HTTP and WebSocket request is re-checked against the user, their session
  version and their permission. The proxied page always runs in a CSP sandbox
  with an opaque origin, so third-party map scripts can no longer read panel
  tokens or call the panel API. Panel cookies and authorization headers are no
  longer forwarded to the game container.
- The unauthenticated `/api/worlds`, `/api/tiles` and `/api/webmap-ws` proxy
  routes and the web map exemptions from the CSRF and setup checks are gone.
- The file write rate limit keys anonymous clients by IPv6 subnet, so rotating
  addresses inside a prefix no longer dodges it.

**KyuubiSoft API plugin 2.0.0**
- Every HTTP route, `/metrics` and the WebSocket require
  `Authorization: Bearer <token>`; the WebSocket upgrade is authenticated
  before the handshake (no unauthenticated `101` anymore). Without a
  configured token the API answers `503` (fail-closed). Constant-time token
  check. CORS is off by default, with an optional explicit
  `corsAllowedOrigins` allowlist.
- The panel generates a random per-server plugin token, stores it in its data
  volume (`plugin-tokens.json`, mode 0600, never exposed through the API or the
  file manager), writes it into the plugin config before every start/restart,
  at boot and on plugin install, and sends it with every plugin request and
  WebSocket. Containers created by the panel receive it via
  `KYUUBISOFT_API_TOKEN`.
- The dashboard explains when the plugin rejects the panel token or has none
  ("restart the server from the panel") instead of a generic error.
- The file manager blocks every `config.json` variant (`.bak`, `.tmp-*`,
  `.corrupt-*`) and the whole `config/kyuubisoft-api/` directory. An
  unreadable plugin config is backed up to the panel's own data volume
  instead of the server directory, and writing the token never follows
  symlinks in the server directory shared with the game container.

### Fixed (hotfix)

- The watchdog no longer reports `server.crashed` (webhooks, Discord,
  notifications, crash capture) or auto-restarts after a stop or restart from
  the panel UI, the setup wizard, scheduled restarts, rollback, or a `/stop`
  typed into the panel console.
- 2FA backup codes were never accepted; they now work with or without the dash
  and in any letter case.
- Requests no longer hang when the user store fails; the auth middleware,
  auth routes, console, bulk player actions and the WebSocket console answer
  with an error (HTTP 500 / close code 1011).
- Scheduled commands and event-action rules that the panel would skip (saved
  before creators were recorded, or whose creator lost the console permission)
  are flagged with a `blockedReason`; the scheduler shows a "not running" badge
  with an **Approve** button for admins
  (`POST /api/scheduler/commands/:id/approve`,
  `POST /api/event-actions/:id/approve`, re-checked and audited).
- The web map notices when its session ends (panel restart, 12-hour limit,
  revoked permission) and shows a "Map session expired" overlay with a reload
  button; while the page is open the session is kept alive and renewed before
  the limit.
- A rejected `Assets.zip` no longer wipes the currently extracted assets.
- Shell scripts keep LF line endings on Windows checkouts (`.gitattributes`),
  so locally built images start again.

### Server lifecycle, updates, backups and image

Rebuild **both** images (game server and manager) and use the updated
`docker-compose.yml`; see **Upgrade notes** at the end of this section.

**Stop, restart and crashes**
- Stopping or restarting the server no longer kills it without saving. The
  start script forwards SIGTERM to the server, and the panel stops it with
  `/stop`, waits until it has saved and exited, and only then falls back to
  `docker stop`. Compose gives the server 120 s to shut down
  (`stop_grace_period`, panel side `SERVER_STOP_TIMEOUT_SECONDS`).
- One graceful lifecycle for every stop/restart path (dashboard, setup,
  scheduler, watchdog, updates, rollback, restore, deleting an extra server)
  with an optional in-game countdown; operations on the same server never
  overlap. Deleting an extra server used to stop it with a 10-second
  `docker stop`.
- The game container runs without a TTY (`tty: false`), so Ctrl+C in
  `docker attach` no longer shuts the server down, and console logs are
  decoded correctly with and without a TTY. The first console command after
  the panel (re)connected is no longer lost, and a console that cannot be
  reached is reported as an error instead of success.
- The watchdog explains why a server stopped (clean `/stop`, signal, crash,
  out of memory, authentication failed, broken mod, missing assets, …), no
  longer treats an in-game `/stop` as a crash, never auto-restarts failures a
  restart cannot fix and also notices crashes Docker restarted before the next
  poll. It no longer auto-restarts a crashed server that was stopped or taken
  over by the panel (e.g. for a restore) in the meantime. The `WATCHDOG_*`
  settings from `.env.example` now reach the panel.
- The start script prints a plain-text diagnosis for every exit code (with a
  hint to `/auth login device` for authentication failures) and no longer lets
  Docker retry failures a restart cannot fix.

**Scheduled restarts**
- Scheduled restarts warn players on screen (`/notify`, a large title in the
  last minute), save all worlds 10 seconds before, stop the server cleanly and
  take the optional backup while it is stopped. New option to restart only
  when no players are online; the scheduler shows the restart plan and a
  running countdown.
- Cancelling a scheduled restart really cancels it (it used to be re-armed a
  minute later), and players are told when a countdown is cancelled.
- Restart times are checked: strictly `HH:MM`, at most 24, at least 60
  minutes apart (also across midnight), so the default 30-minute countdown,
  the stop, the backup and the boot always fit in. An invalid time used to
  restart the server in a loop; it is now refused when saving, and a stored
  plan is corrected (with a log warning) when the panel starts. At most 10
  countdown warnings are kept.
- The old "Backup before restart" switch in the backup settings never did
  anything; its value now carries over to the restart plan's backup option,
  and the duplicate switch is gone.
- The scheduler's welcome message works: it is posted in chat when a player
  joins (requires the KyuubiSoft API plugin; Hytale has no private messages).

**Updates**
- The Update Center works with the server's own updater: the updater folder
  is a persistent mount, `Assets.zip` and the launcher are where the updater
  expects them, and a staged update is installed by the start script before
  Java starts. Update settings are written under the key the server reads.
- The server is started with `--universe`, `--backup-dir` and `--mods` for the
  panel's folders, so native backups contain the worlds and uploaded plugins
  are actually loaded.
- JAR rollback no longer overwrites the running JAR: it stops the server,
  swaps the JAR (and its AOT cache) and discards a staged update, which the
  next start used to install again. A downloaded update can also be discarded
  while the server is stopped.
- The Update Center refuses to apply or download while another
  stop/start/rollback/restore runs and asks before installing a build of
  another patchline. A stop requested while the start script installs an
  update no longer starts the server afterwards.
- Rollbacks, JAR snapshots, the update history and the update settings never
  follow a link the game server could have put into its folders. A file is
  only read or copied when it is a regular file with a single link inside its
  folder; a linked `HytaleServer.jar`, `Assets.zip` or `Licenses` folder (or
  one with an extra hard link) stops the action with a message naming the
  file. `.hytale-version`, snapshot data and the history are replaced instead
  of written through, and a `config.json` that is a link is refused. Such a
  link used to make the panel copy its own files (secrets) into the server
  folder or overwrite them.
- A rollback, saving the update settings with a restart and the downloader
  self-update no longer fail in the browser after 30 s while the server is
  still working. A second rollback, save or start while one of them (or any
  stop/start/restore) runs is refused (`409 lifecycle_busy`) instead of running
  again afterwards, and the Update Center locks its buttons meanwhile.
  Rolling back to the oldest of five snapshots no longer deletes it first.
- The Update Center notices when the game container uses another updater
  folder than the panel (an older `docker-compose.yml` with a new image):
  downloads, applying, the previous version and rollbacks are then blocked
  with a hint to update the compose file. A staged update the panel could not
  see used to be installed over a rollback.
- Switching the patchline discards a downloaded update (and a running
  download) of the old patchline, and after the downloader installed a build
  the start discards an update staged before; the start script used to install
  it over the new build. With the server stopped the switch now really deletes
  the server files.
- The server version is read from the JAR itself (`--version` and the JAR
  manifest) at every start. The downloader runs with a timeout and a lock, and
  its self-update is only reported or run after confirmation. The downloader,
  its lock and its time limit run as the server user, also for the panel's
  version checks and the downloader update, so root no longer opens files in
  the server's downloader folder.
- Legacy update settings in `config.json` are only migrated while the server
  is stopped, and the setup wizard no longer drops JVM settings and boot
  commands.

**JVM and server arguments**
- The game container checks the RAM, JVM and server arguments from the panel
  again at every start, with the same rules as the panel. Values saved by an
  older panel version that would load code (`-javaagent`, `@argfiles`, native
  library paths), overwrite files in the server directory or keep the server
  from starting are left out with a warning, and options Java itself rejects
  are dropped so the server still starts.
- Extra JVM arguments are stricter: `-D` only for the server's own `hytale.*`
  properties and a few Java ones, `-Xlog` only to stdout/stderr or `logs/`,
  and at most one garbage collector (it replaces the default G1).
  `--early-plugins` is no longer accepted as an extra server argument.
  Operators can still pass anything through `EXTRA_JAVA_ARGS`.
- Saving the JVM settings is no longer refused because of a maximum RAM that
  is already in use; only a new value is checked against the container limit.
  The documented rule now matches the panel's: the limit must hold the heap
  plus a quarter of the limit, at most 1.5 GB (8G limit: heap up to 6.5G).
- Tokens passed in `EXTRA_SERVER_ARGS` or `EXTRA_JAVA_ARGS`
  (`--session-token`, `--identity-token`, `-D…password=…`) are masked in the
  container log.

**Backups and restore**
- Restoring a backup works again in the standard Docker setup. The panel no
  longer renames the bind-mounted data directory (which failed with "device or
  resource busy"); it stops the server cleanly, saves the current state as a
  safety backup, swaps the directory contents in place with a crash-safe
  journal, keeps its own files (panel settings, machine id) and starts the
  server again.
- Restores, server-backup restores, world restores and world imports run as
  background jobs with progress on the page, so the panel stays responsive.
  API scripts can keep the old blocking behaviour with `?wait=true` (backup
  restores).
- Restored and imported archives are checked before anything is unpacked (no
  links, special files, absolute paths or `..`, no ambiguous tar headers),
  ownership from the archive is never applied, and the unpacked size is capped
  (`ARCHIVE_EXTRACT_MAX_GB`, default 50) with a free-space guard. The check
  reads the archive member by member and stops at the first problem; member
  names are limited to 1024 bytes and an archive to `ARCHIVE_MAX_ENTRIES`
  (default 500 000) files and folders, so a small archive can no longer
  exhaust the manager's memory or the inodes of the data volume. Tar headers
  are read the way the manager's BusyBox tar reads them (number fields,
  prefix field) and zip names the way unzip picks them; this was verified
  against both extractors in the manager image.
- A restore journal the panel did not write (for example one planted in the
  data folder, or one pointing at a link) is discarded with a log warning
  instead of moving files or blocking every later restore. Leftover restore
  and staging folders are deleted without following a folder the game server
  swaps for a link while they are removed.
- Panel self-backups (panel database, users, settings) are kept in the
  manager's own data volume instead of the backups volume, which the game
  server can read; see the upgrade notes.
- The server's own backups (`/backup`) on the Backups page: create, list,
  download, upload off-site, delete and restore. They stay consistent with
  players online. Panel backups of a running server now save all worlds first.
- Backup retention only deletes automatic backups (new `auto_` prefix), never
  a manual backup whose name happens to contain "auto". An event rule with a
  backup action can no longer trigger itself in a loop.
- Removed the unused `scripts/backup.sh`.

**Game server image**
- The container is only healthy while a `java` process runs and the game's UDP
  port is bound (`scripts/healthcheck.sh`); the old check always reported
  healthy.
- Faster, quieter starts: file ownership is repaired in one pass that only
  touches entries with the wrong owner (200k-file world: ~6 s → <1 s) and no
  longer rewrites the ctime of every file. Opt out with `FIX_OWNERSHIP=false`.
- The saved server login (`auth.enc`) is encrypted with a generated key file
  in the auth volume (`HYTALE_AUTH_KEY_FILE`) instead of a machine id kept in
  the world folder and therefore in every world backup. Existing logins are
  migrated on first start.
- The downloader's OAuth token is no longer copied into the auth volume; the
  panel reads it through a read-only mount. The start scripts can no longer
  be replaced by the server user (`/opt/hytale` is root-owned), and root no
  longer follows links in the server-owned volumes: `.hytale-version` and the
  unpacked download are written and moved as the server user, and the
  patchline from `panel-config.json` is only used when it is a plain name
  (`[a-z0-9-]`).
- `docker stop` while the container is still downloading, waiting for the
  downloader login or for server files ends within a second; it used to wait
  for the whole grace period (120 s) and then kill the container. A download
  cut short this way is removed so the next start does not take it for a
  complete file; unpacking a downloaded build always finishes first.
- Old server logs and stale lock files are removed on start
  (`LOG_RETENTION_DAYS`, default 14; `LOG_MAX_FILES`, default 50).
- The image is based on the Java 25 JRE instead of the JDK (568 MB → 441 MB).
  Plugins that need JDK-only modules can build with
  `--build-arg JAVA_IMAGE=eclipse-temurin:25-jdk-noble`.

**Upgrade notes**
- Rebuild both images and take over the new `docker-compose.yml` (new mounts
  for the updater and the downloader, `tty: false`, `stop_grace_period`). If
  you keep your own compose file, both services must mount the same `updater`
  folder (writable for the manager); otherwise the Update Center blocks
  downloads, applying and rollbacks and says so.
- Plugins in `plugins/` are loaded from now on (they never were). An old,
  incompatible JAR there stops the server with exit code 9; check the folder
  before you update.
- Server logs older than 14 days or beyond the newest 50 files are deleted on
  start; set `LOG_RETENTION_DAYS=0` and `LOG_MAX_FILES=0` to keep them all.
- The first start migrates the saved server login without a new
  `/auth login`. Rolling back to an older image afterwards needs a new login.
- Stored JVM or server arguments that fail the new checks are skipped at start
  with a warning in the container log ("Ignoring … from the panel"); fix them
  in the settings.
- A restore now stops the server and replaces the data directory instead of
  merging into it; a safety backup `manual_pre_restore_<timestamp>` is taken
  first and is not deleted automatically. Backups that contain symlinks cannot
  be restored any more.
- Restore endpoints answer `202` with a job; poll `GET …/jobs/:id` or use
  `?wait=true`. `POST /rollback` takes `discardStaged` instead of `force`, and
  switching the patchline on apply needs `allowPatchlineSwitch`.
- World imports only create new world folders; importing over an existing
  world is refused.
- Automatic backups are now named `auto_<label>_<timestamp>`; older automatic
  backups are still covered by the retention. Server backups `backup_*` that
  older images wrote into the backups folder (`ENABLE_BACKUP=true`) are no
  longer removed by it; delete them by hand.
- Panel self-backups now live in the manager volume under
  `/app/data/panel-backups/` and are named `panel-backup_<timestamp>.tar.gz`.
  On the first start the panel moves the copies an older version left in
  `<backups>/_panel/` to `/app/data/panel-backups/from-backups-volume/legacy-…`
  (they lay where the game server could change them; check one before you rely
  on it). Links are never followed and nothing there is deleted recursively;
  whatever is not moved (unfinished `.stage_*` snapshots, unknown files, files
  over the size limits) stays and is named in the log; delete it by hand. If
  copying fails, the move is tried again on the next start. The local
  self-backups now share the manager volume, so only the off-site upload
  protects them against its loss.
- Scheduled restart plans with times less than an hour apart lose the later of
  two close times on the first start (warning in the log); check the plan.
- Deleting an extra server answers `409` (`SERVER_STOP_FAILED`) when the
  server cannot be stopped or another operation is running on it; nothing is
  removed then. `POST /api/scheduler/backup/run` needs `backups.create` in
  addition to `scheduler.edit`.

### Platform

- The manager runs on Node.js 24 LTS (Node 20 reached end of life); Docker,
  CI (`.nvmrc`) and `engines` are aligned. Docker base images are pinned by
  digest, and the build toolchain no longer ends up in the runtime image.
- bcrypt 6 (existing password hashes stay valid) and better-sqlite3 12 for
  Node 24; known vulnerabilities in runtime dependencies fixed, including
  denial-of-service issues in ws, multer and compression (backend audit 40 →
  10 findings, none critical; frontend 31 → 19). Unused express-ws,
  openid-client and proper-lockfile removed; vitest 5, dockerode 5.

### Breaking changes and upgrade notes

- **Rebuild and redeploy the manager image**, then open the dashboard: it
  offers the KyuubiSoft API 2.0.0 update. Install it and restart the server
  **from the panel** so the plugin picks up its token.
- Scripts calling the plugin API directly must send the bearer token. The
  plugin keys `authEnabled`, `corsEnabled` and `corsOrigin` are ignored;
  `insecureDisableAuth: true` disables auth for isolated development setups
  and logs a warning at every start.
- `scheduler.edit` alone no longer allows scheduling commands; saving or
  running quick commands needs console permission. Scheduled commands saved
  before this update have no recorded creator and only run commands that need
  no admin permission — the scheduler marks them as "not running"; an admin
  approves them once with the **Approve** button. Review existing event
  actions after the update.
- Operators lose `/auth` and `/save-off`.
- API keys scoped to `console.execute` lose admin-level commands; add
  `console.execute.admin` to the key if it needs them. WebSocket tickets for
  API keys need `console.view` or `players.view` on the key itself.
- `POST /api/servers` requires `MULTISERVER_ENABLED=true`; the current default
  server can no longer be deleted (switch the default first), and a failed
  container removal returns 502 and keeps the registry entry.
- The web map in the panel requires `players.view`. Old direct links to
  `/api/webmap/` and the `/api/worlds`, `/api/tiles`, `/api/webmap-ws` routes
  no longer work; open the map from the panel's Web Map page.
- Symlinks that lead out of a file manager root (for example `server/universe`,
  `server/mods`, `server/plugins` inside the game container) are no longer
  followed; use the Data, Mods and Plugins roots instead. World imports reject
  archives with links, self-extracting or prepended zips and empty archives.
- A corrupt `users.json` blocks all logins until it is repaired or restored.
  Deleting the file re-creates only the `.env` admin; all other accounts are
  lost.

### KyuubiSoft API 2.1.0: command replies, live server data and mod panels

The panel bundles KyuubiSoft API **2.1.0** and offers it as an update from the
dashboard. Everything below needs the plugin; without it the panel keeps
working as before (stdin console, log-based status).

**Console and commands**
- Console commands return the server's real answer: the panel runs them
  through the plugin as `Panel:<user>` and shows the output and the outcome
  (done, still running, unknown command, rejected, failed) below each command.
  The server log names the panel user who ran a command.
- The stdin console is only a fallback when the plugin is missing,
  unreachable, too old or refuses the token; a command that may already have
  reached the plugin is never sent twice. The panel's command checks run
  before both paths.
- Player actions, scheduled commands, event actions, AutoMod and the Discord
  relay report whether a command actually worked instead of always reporting
  success. Player actions in the plugin (heal, kill, teleport, game mode,
  give, clear inventory) report the command's real result. A player action
  the plugin did not answer in time is not repeated on the console, so an item
  is never given twice.
- Messages a command sends after its reply (download progress, results from a
  world thread) are written to the server console instead of being lost. Only
  the user who ran a command sees its reply; the server log records who ran
  it. Replies the panel itself reads from the server log (`/auth`, `/backup`
  and the world save before a panel backup) are also printed there.
- The panel's own lifecycle commands (`/stop`, countdown notices, world save)
  take the same way: through the plugin, with the stdin console as fallback.
- The Update Center keeps reading the installed and staged version from the
  server's files and now also reads the server's answer to its `/update`
  commands: a download the server turns down (not signed in, no newer build,
  a download already running), an apply without a staged update or whose
  backup before the update failed, and a discard that failed are reported
  instead of counting as done, and a failed apply leaves no entry in the
  update history.
- Console autocomplete uses the server's real command list, including the
  commands of installed mods, with syntax hints, descriptions and the server's
  own argument suggestions. Commands the panel does not allow are marked, and
  argument suggestions (player names, groups, …) are only given for commands
  the user may run. The list is cached per server and refreshed when plugins
  load or unload; an unreachable plugin is asked again after 15 s at the
  earliest.
- A console connection queues at most 20 waiting commands; further commands
  are answered with an error.

**Performance**
- Real TPS and tick time per world (10 s / 1 min / 5 min, min/avg/max) with
  each world's target rate (Hytale: 30 TPS). TPS was capped at 20 before, and
  "MSPT" was only the tick interval.
- Performance page and dashboard scale TPS to the target rate, show the real
  tick time and add a "TPS per world" table. The performance history records
  the slowest world together with its target.
- The watchdog TPS alarm works per world and relative to the target
  (`WATCHDOG_TPS_ALERT_PERCENT`, default 75 %, judged on the 1-minute
  average).
- The plugin no longer blocks its network threads: player data is read on the
  player's world thread, commands run on a worker pool and CPU load is sampled
  in the background (`/api/server/performance` on Windows: ~6 s → 0.1 s). A
  stuck world answers `504`.

**Live server data**
- The player details show live data from the running server (game mode,
  health and other stats, ping, groups, join time) and the real inventory,
  falling back to the saved player file when the player is offline or the
  installed plugin is older than 2.1.
- New read-only proxy routes under `/api/server/plugin/*`: server status
  (build, update state, auth state and token expiry, never the tokens),
  plugin and mod load state (including mods the server refused), whitelist,
  bans, permission groups and users, sessions and live player data.
- New panel events `server.shutdown`, `player.gamemode_changed`,
  `player.join_denied`, `world.added`, `world.removed`,
  `plugin.state_changed` and `permissions.changed` for webhooks and event
  actions. Player deaths carry the killer through to events, webhooks and the
  live map.
- `player.join_denied` can be caused by anyone who connects, under any name, so
  wildcard subscriptions (`*`, `player.*`) of webhooks and event actions do not
  include it; select it by its exact name. A webhook receives it at most 10
  times per minute.
- An event action rule runs at most 10 times per minute for the same event
  name; further runs are dropped and logged once per minute. Events a rule
  caused itself and events inside a backup rule's cooldown do not count
  against this limit, and a run it drops does not start the cooldown.

**Mod Status page**
- KyuubiSoft mods can register a status page (metric tiles, tables, notices)
  and admin actions with the plugin. New page **Mod Status** (Management) with
  the permissions `mods.panel.view` (Operator and Viewer) and
  `mods.panel.action` (only Administrator by default, since mod actions run
  with full server rights). Actions marked as dangerous ask for confirmation
  first and also need `console.execute.admin` on that server; the panel reads
  that flag from the plugin, not from the browser. Every run is recorded in the
  audit log, with parameters such as passwords, tokens and URLs masked.
- Mods can send their own events; the panel publishes them as `mod.event` to
  webhooks, event actions, notifications and the replay recorder.
- Mod code runs on its own worker pool with timeouts; a hanging or failing mod
  never blocks the API. Everything a mod returns is size-limited, validated on
  both sides and shown as plain text.
- Webhooks send nested payload values as JSON instead of `[object Object]`, and
  empty values no longer make Discord reject the whole embed.

**KyuubiSoft API plugin 2.1.0**
- New endpoints: `POST /api/commands/execute`, `GET /api/commands`,
  `GET /api/commands/complete`, `GET /api/server/tps`,
  `GET /api/worlds/{name}/perf`, `GET /api/server/status`, `GET /api/plugins`,
  `GET /api/access/whitelist`, `GET /api/access/bans`,
  `GET /api/permissions/groups`, `GET /api/permissions/users[/{uuid}]`,
  `GET /api/sessions`, `GET /api/players/{name|uuid}/live` and
  `/api/mods/panel…`. `GET /api/players/{name}/inventory` and `/appearance`
  return real data (`501` where the server build offers none).
- The WebSocket really sends `tps_update` and `player_death`, plus the new
  events `commands_changed`, `player_gamemode`, `player_join_denied`,
  `world_added`, `world_removed`, `server_shutdown`, `plugin_state`,
  `permission_changed` and `mod_event`. New per-world Prometheus series.
- Uptime counts from the server start, `maxPlayers` comes from the server
  config, entity and chunk counts are real and CPU load is never negative.
  Chat messages cancelled by other mods (mutes, filters) are no longer
  forwarded.
- Query strings no longer break routing, invalid JSON gives `400`, and errors
  never expose internal exception text (a failing mod is reported by its
  exception class only). Plugin reloads work: the API port is opened in
  `start()` and released on shutdown.
- With `insecureDisableAuth` the API is read-only: every method except GET,
  HEAD and OPTIONS (commands, player and mod actions) answers `403`.
- `player_join_denied` is sent at most once per name in 30 s. Mod event
  payloads are also limited in total (2000 values, 32000 characters), and
  live-data requests queue at most 32 deep (`503` beyond that).
- The manifest declares `ServerVersion` `0.7.0`, so the server no longer warns
  about a missing target version.
- For mod authors: a compile-only `KyuubiSoftAPI-panel-api-2.1.0.jar` and the
  README section "Integrating your mod".

**Upgrade notes**
- Install the 2.1.0 update from the dashboard and restart the server from the
  panel. The plugin config moves to
  `mods/KyuubiDDragon_KyuubiSoftAPI/config.json`; the old file is migrated and
  removed on first start. `insecureDisableAuth` and `corsAllowedOrigins` are
  only taken from the old file while no new one exists. The new folder is
  blocked in the file manager because it holds the token.
- Commands with a wrong 0.7 syntax (for example kick or ban with a reason) now
  fail visibly instead of reporting success.
- "MSPT" is now the real tick time (around 0.5 ms instead of ~33 ms), and the
  main TPS figure shows the slowest world instead of the default world. An
  explicit `WATCHDOG_TPS_ALERT` stays an absolute threshold, now measured
  against 30-TPS worlds; `docker-compose.yml` leaves it empty and passes
  `WATCHDOG_TPS_ALERT_PERCENT` (default 75) instead.
- The plugin's `/inventory` and `/appearance` responses have a new shape.
- On the first start the built-in Operator and Viewer roles get
  `mods.panel.view`, exactly as new installations; `mods.panel.action` stays
  with Administrator. Custom roles are not changed: add the permissions to
  them yourself. The migration runs once, so a permission you remove from a
  built-in role later stays removed.
- Event action rules and webhooks subscribed with `*` or `player.*` no longer
  see refused joins; subscribe to `player.join_denied` explicitly if you need
  them.

### Hytale 0.7 compatibility and KyuubiSoft API 2.1.1

The panel now speaks Hytale 0.7 everywhere it touches the game server: access
files, server and world configs, console, commands and player actions. Tested
against Hytale 0.7.3 and 0.7.4. Rebuild the manager image; it bundles
KyuubiSoft API **2.1.1**. See **Upgrade notes** at the end of this section.

**Whitelist, permissions and bans**
- The whitelist page reads and changes the Hytale 0.7 join permission
  (`RequireJoinPermission` plus `hytale.server.join` per player) instead of the
  retired `whitelist.json`, live from the running server or from its files
  while it is stopped.
- The permissions editor no longer writes player names as keys into
  `permissions.json` (which kept the server from starting). Groups keep their
  parent and all unknown fields, and changes on a running server go through
  `/perm` and are verified.
- The ban list reads the 0.7 `bans.json` format (and the old one), shows
  expiry, author and unreadable entries, and bans or unbans through `/ban` and
  `/unban` or, with the server stopped, in the file. Bans from the player list,
  the ban list and bulk actions use the same path and send the player's UUID.
- Hytale 0.7 has no temporary bans: the panel issues a normal ban and lifts it
  when it expires, by UUID and only while the server's ban is still the one
  the panel issued. If the server does not confirm the unban (for example
  while it cannot look up offline players), the panel keeps the ban open and
  tries again later. A temporary ban on a player who is already banned is
  refused, and every permanent ban or unban closes the panel's temporary bans
  of that player.
- A one-time migration of access files from before Hytale 0.7 runs before
  every start through the panel or on demand (player names resolved to UUIDs,
  backups kept, safe to run again); its report, including whitelist names that
  could not be resolved, is shown on the access pages.
- The access pages show whether data is live or from the files, what the
  server cannot read, and clear error messages in every panel language.

**Server and world configuration**
- The configuration page shows only real Hytale 0.7 settings with help, limits
  and a "Live"/"Restart" badge per field. Max players and view radius apply
  instantly on a running server and count only when the server confirms them.
- Saving a setting the server only reads at start asks to "Save and restart"
  while the server is running, instead of writing a file the server would
  overwrite. Config files are validated, backed up as `.bak` and written
  atomically without following links; unknown keys and large world seeds are
  kept exactly.
- The world editor uses the server's real field names (day/night length, game
  mode, block spawners, time pause); PvP and the time pause switch live. World
  configs belong to the default server; requests scoped to another server are
  refused instead of acting on the default server.
- The setup wizard writes only settings Hytale knows (join permission for the
  whitelist, max view radius, update mode), offers only Adventure and
  Creative, keeps the OP switch off and needs only one restart at the end.
- Settings older panel versions stored under names Hytale never read
  (whitelist, OP, view radius, invalid game mode, world day/night overrides)
  are cleaned up once, with a notice on the configuration page.
- `SentryDsn` (new in Hytale 0.7.4) is a known setting: an empty value or a
  URL is kept, any other type is refused.

**Console and logs**
- One shared log stream per server: two consoles opening at once both get the
  live log, Docker log streams are no longer leaked, and a late stream error
  can no longer crash the panel. Lines split across chunks, stack traces and
  multi-line command answers stay together; times are UTC and shown in local
  time, with the logger name and a Debug filter.
- Commands typed while connecting are sent once connected, a heartbeat detects
  dead connections, a slow connection skips log entries and says how many,
  console rights are checked again every 30 seconds, and commands are rate
  limited.
- Without the plugin, one shared, serialized stdin console per server
  re-attaches after a container restart, so parallel commands are neither lost
  nor reported as sent when they were not. Backslashes and `!` are escaped for
  the server console's line editor, which used to drop backslashes and replace
  `!!`, `!$` and `!word` with earlier console lines.
- "Load all" reads the server's own log files (newest 5 files, up to 8 MiB and
  10,000 entries), never follows links and says when older entries were left
  out.
- Join/leave tracking uses the plugin's events. Without the plugin it follows
  the server's join/leave log records, even while no console is open, and only
  trusts lines exactly as the server's log formatter writes them.

**Commands and player actions**
- The console only runs commands the game server actually has: the panel reads
  the server's own command list (vanilla and mod commands, cached and kept
  while the server is offline) and falls back to the Hytale 0.7.3 commands. A
  fixed policy decides the permission: information, announcements, time,
  weather and saving need `console.execute`; everything else, including every
  mod command, needs `console.execute.admin`.
- Player actions use the Hytale 0.7 syntax (heal, respawn, effects, kick),
  report the server's real answer and say when a command only reached the
  console without confirmation.
- Hytale 0.7 has no chat mute and no private messages: the mute and message
  actions answer "not supported" instead of pretending to work,
  auto-moderation warns instead of muting, and kicks no longer send a reason
  (it stays in the punishment history).
- Text in announcements, the Discord relay, the welcome message and ban
  reasons is no longer cut down by a shell filter; only characters the Hytale
  command parser would reject are replaced.
- The default quick commands are Hytale 0.7 commands (save worlds, list
  players, time, weather, memory, performance); unedited old defaults are
  updated automatically, also in demo mode.
- The help page, the console command reference, autocomplete and
  `docs/COMMANDS.md` list Hytale 0.7 commands with the panel permission each
  needs, plus every command of the connected server.

**Event actions**
- Joins and leaves the panel reads from the server log (no plugin connection)
  no longer run command rules; announcements, backups, webhooks and the online
  list still get them, and events from the plugin run every rule as before.
  Saving a command rule on joins or leaves for a server without the plugin
  returns a warning saying so.
- Saving a command rule whose template uses free-text placeholders (such as
  `{message}`) returns a warning, since whoever causes the event can add words
  or arguments to the command.
- Player names starting with a hyphen are refused wherever the panel puts a
  name into a command, so a name like `--confirm` cannot be read as an option.

**KyuubiSoft API 2.1.1**
- Player actions use the Hytale 0.7 syntax: heal restores health and stamina,
  respawn uses the variant that takes the player, and clearing an inventory is
  done directly on the player's world thread (the server's `/inventory clear`
  only clears whoever runs it). An unexpected error answers with a fixed
  message and logs the details on the server only.
- The public API for mods is unchanged; mods built against 2.1.0 keep working.

**Security**
- Changing the server's own rights through the permissions page always needs
  `players.op` as well: any `hytale.*` permission (granted or denied) or
  wildcard over it, the default group, groups that carry such rights, moving
  players into or out of them, and deleting such groups. Mod permissions on
  single players stay free. The change goes to the exact player it was checked
  for.
- The file manager and the generic config routes no longer read or write the
  server's access files (permissions, bans, whitelist and their copies). The
  configuration page's file editor asks for the access rights to read or
  write them and refuses content the server could not read.
- Turning on the server's `--allow-op` start flag needs `players.op` in
  addition to `config.edit`, since every player could then make themselves an
  operator; turning it off still needs only `config.edit`. It stays off by
  default.

**Upgrade notes**
- Install the 2.1.1 update from the dashboard and restart the server from the
  panel.
- Existing `config.json`, world configs and access files are rewritten once
  (with `.bak` backups) on the next panel start while the server is stopped,
  or before the next start through the panel.
- Custom roles with `players.permissions` but without `players.op` can no
  longer change Hytale core permissions, the default group or groups with core
  rights. "Save and restart" on a running server needs `server.restart` as
  well.
- The built-in Operator role can no longer open the access files in the file
  manager or the generic config routes; use the whitelist, permissions and ban
  pages. Groups with names longer than 64 characters (created outside the
  panel) can no longer be deleted through the panel.
- Scheduled commands and event actions with commands Hytale 0.7 does not have
  (for example `/save-all`, `/list`, `/mute`) no longer run; the scheduler
  marks them. The admin console tier may now run every server command,
  including mod commands; the plain tier is narrower (`/tp`, `/spawn`,
  `/warp`, `/effect` and `/heal` need admin).
- The setup wizard and the quick settings no longer offer Survival or
  Spectator, and the wizard's whitelist switch is off by default.
- API changes: the console WebSocket sends logs as `log_batch` (the panel
  understands both forms; adapt your own clients); the world API renames the
  day/night override fields and returns `seed` as a string; groups use
  `parent` instead of `inherits`; `POST /api/players/:name/mute` and
  `/message` answer `501`; world config routes for a server other than the
  default answer `409` (`default_server_only`); a temporary ban on a banned
  player answers `409` (`already_banned`).

### Multi-server: server-scoped panel, per-server data and server access lists

Multiserver is still experimental and stays off by default
(`MULTISERVER_ENABLED=false`). With it on, every server-bound page, route and
background job acts on the selected server, and accounts and API keys can be
limited to some servers. With it off, the panel works on the primary server as
before; the security fixes below apply either way. Rebuild both images and
re-create the stack (`docker compose up -d`). See **Upgrade notes** at the end
of this section.

**Servers and containers**
- Server registry schema v2: the per-server plugin port is gone (the
  KyuubiSoft API plugin always listens on 18085 inside its container), and
  additional servers record their host folder. Existing `servers.json` files
  are migrated on start; the original is kept as `servers.json.v1.bak`.
- A damaged `servers.json` is no longer replaced by a fresh single-server
  registry. The panel keeps a copy (`servers.json.corrupt-<time>`), logs what
  is wrong and refuses to start.
- Every service resolves a server's container, folders and plugin endpoint
  through one server context. An unknown server id is an error instead of
  silently acting on the default server.
- Additional servers are created from the primary game container: the exact
  image it runs (not a tag that may have moved on), its network, memory and
  CPU limits and log rotation, plus an allowlist of its settings. Secrets such
  as the auth key file, download URLs or the primary's plugin token are never
  copied. `HYTALE_IMAGE` is the only way to pick another image.
- Host ports for new servers are checked against every Docker container,
  running or stopped, and the registry. A taken port answers `409` with its
  owner, and game ports stay below 32768. The plugin port is no longer
  published, and map ports only when requested (bound to `WEBMAP_BIND`).
- New servers report `waiting_for_files` until their game files are present,
  and the create response says how to get them there. A server that waits for
  its Hytale downloader login reports the login link and code
  (`pendingLogin`); the Servers page and the dashboard show both with the
  remaining time.
- On start the panel matches additional servers with their containers:
  entries stuck in "creating" become ready or broken, and foreign panel
  containers are reported, never removed (also on demand via
  `POST /api/servers/_reconcile`). A server whose container is found again
  does not re-run the "server added" steps, so account and key server lists
  keep it and scheduled jobs do not run twice.
- Deleting a server with its data moves its folder to `instances/.trash`;
  only an explicit purge, confirmed by typing the server's name, deletes it.
- Memory and CPU limits can be set per server when it is created and changed
  later without a restart; a limit the server's heap does not fit is refused.
- The default server can be any registered server (with Multiserver on and
  the new `servers.manage` permission); legacy `/api/<resource>` routes follow
  it. Setup and first-run installs stay on the primary server. The default
  pointer moved to `/api/servers/_default` (`/default` keeps working).
- New permission `servers.manage` for editing servers, changing the default
  server and reconciling; roles with `servers.create` receive it
  automatically.
- The game container links `universe`, `mods`, `plugins`, `.auth` and
  `prefabs` in its server folder with relative targets and replaces the
  absolute links of older images on start.
- The manager reaches the Docker socket through a group of its own
  (`dockersock`) carrying the socket's GID, also where that GID belongs to
  another group (Docker Desktop: GID 0, with a note in the log pointing to a
  socket proxy).

**Data and settings per server**
- Patchline, start flags (early plugins, Sentry, OP), JVM settings and the
  auto-update switch are stored per server in that server's own
  `panel-config.json`. A patchline switch removes the game files of the
  selected server only. The Update Center checks each server's own patchline
  with its own downloader, and the update history is kept per server.
- The Hytale downloader login and the Hytale server sign-in work per server
  (`/api/servers/:id/server/hytale-auth/*`; `/api/auth/hytale/*` stays for the
  default server). The sign-in reports how long the server says its device
  code lives.
- Worlds and world configs work for every server: list, details, backups,
  import, restore, pre-generation and the world editor use the selected
  server's world folders. Live world settings are remembered per server.
- The JVM page shows the heap defaults of the selected server's container.
  KyuubiSoft API plugin pages, memory stats, player files and crash reports
  belong to the selected server.
- Mods, plugins and the mod stores (Mod Store, Modtale, StackMart,
  CurseForge, CFWidget) act on the selected server, including the "installed"
  lists. The primary server keeps its existing lists where they always were;
  additional servers start empty. The store catalogs stay shared, and the
  hourly CFWidget check runs for every server the panel can see.
- The file manager and the mod and plugin config editor work on the selected
  server's folders; a path of another server is refused. Installing
  EasyWebMap configures the map port of the server it is installed on.
- Every server has its own auto wiki (`/api/servers/:id/wiki`); public wiki
  access still covers only the default server.
- The Asset Explorer cache stays shared by all servers. Its status says which
  server the cache was extracted from (`cacheSource`), and the panel asks
  before replacing another server's cache.
- Players, sessions, playtime, statistics and player notes are kept per
  server; each server keeps its own `players.json` and reads its own universe.
  Stopping one server only marks its own players offline.
- Chat log and death positions are stored per server (`servers/<id>/` in the
  manager data folder; the primary server keeps its existing folders), and
  chat messages carry their `serverId`.
- Live map positions, replay recording, performance history (TPS, MSPT, CPU,
  memory) and map sessions are kept per server, and the WebMap proxy follows
  the server a session was opened for. The live map socket accepts
  `/api/servers/:id/players/locations/ws` and keeps serving the default server
  to older clients.
- Punishments always store the server they were issued on; lists, unbans and
  unmutes only touch that server. One-time database migrations assign
  punishments, crash reports and play sessions from single-server installs to
  the primary server, and existing player notes to the default server.
- Scheduler settings are written per server, one save after another, and
  saved before they take effect.
- Event actions count their run limit per server; a rule for one server no
  longer fires for another server's events or for panel-wide events.
- Webhooks take an optional `serverIds` filter (empty means all servers, as
  before); payloads include `serverId` and `serverName`, and the Discord and
  Slack footer names the server.
- Prometheus reports `kp_online_players{server}` and `kp_servers_registered`.
- The audit log names the real server for start, stop and restart, and
  activity log entries about additional servers name the server.
- The Discord bot bridges the default server only (chat, relay and slash
  commands).

**Server access per account and API key**
- Accounts (`allowedServers`) and API keys (`serverIds`) can be limited to a
  list of servers. No list means every server, so existing accounts and keys
  behave as before; admins ignore their own list. A new account gets at most
  its creator's servers, and a new API key takes its list in the same request.
- Server lists are enforced on every server-bound route (scoped
  `/api/servers/:id/...` and legacy), in the server registry, for console
  commands including stored ones, for WebSocket tickets, and on the console
  and live map sockets at connect and on every heartbeat. Refusals answer
  `403 SERVER_NOT_ALLOWED`.
- New endpoints: `GET /api/auth/me/servers`,
  `GET/PUT /api/auth/users/:username/servers` and
  `GET/PUT /api/auth/api-keys/:id/servers`.
- `GET /api/servers` lists only the servers the caller may use. Adding
  servers, moving the default, reconcile, the trash, replay retention, public
  wiki access and Asset Explorer cache actions need access to every server.
- Accounts with a server list do not get panel-wide rights (`users.*`,
  `roles.manage`, `apikeys.manage.all`, `webhooks.manage`, `settings.edit`,
  `audit.view`, `audit.export`, the activity log); API keys with a server list
  cannot manage keys. Webhooks and event action rules of limited accounts
  only show and touch their servers.
- In-app and push notifications only reach accounts that may see the event's
  server; panel-wide events only reach unrestricted accounts with the
  matching right.
- Every event action, announcements and backups included, only runs while
  its creator may still use the target server. Rules the panel keeps itself
  (the scheduler's welcome message) only run for their own server.
- Player data export and erasure cover the server they are requested for,
  matched by name and by that player's UUIDs on that server. Every server at
  once is an explicit option (`?allServers=true`) for accounts with access to
  every server. Punishments still in effect are kept, so a running temp-ban
  still ends.
- A deleted server is removed from every account and key server list, and a
  server added later under the same id starts without those grants.

**Panel**
- Requests for server-bound areas go to `/api/servers/:id/...` for the
  selected server; panel-wide areas (accounts, roles, settings, webhooks,
  audit) are unchanged. With Multiserver off, nothing changes.
- Switching servers cancels open requests, clears the console, re-creates the
  current page and reconnects live sockets, so no data of the previous server
  stays visible. Download links, item icons, player avatars, the replay
  stream, the allow-op banner and the web map entry follow the selected
  server.
- The server picker shows whether a server is running, is hidden for
  accounts without `servers.list` and is available on phones. When the active
  server is deleted or no longer allowed, the panel falls back to an allowed
  one.
- The Servers page shows the server state (including "waiting for files"),
  whether the game files are present, the limits, the trash and the notes
  from creating a server; the plugin port and image fields are gone.
- Accounts and API keys can be limited to chosen servers in the account and
  key editors; "all servers" is stated explicitly, the editor notes that a
  list removes panel-wide rights, and it is hidden while Multiserver is off.
  The webhook form has a server selection.
- Stopping or restarting a server from the command palette asks first.
- The frontend has a test runner (`npm test`, vitest).

**Security**
- Additional servers never read or write another server's files through
  links in their folders. For an additional server, the image's
  `server/universe` link pointed at the primary server's data inside the
  panel, so its world list, world configs, world backups and saved players
  showed (and could change) the primary server's. World, player and config
  folders are now used only when they really lie inside the server's own
  folders.
- Files the panel writes into folders a game server can write to are
  replaced instead of written through a link placed under their name, and are
  only read when they are regular files: mod store downloads, install lists,
  `players.json`, scheduler settings, setup and panel config, the config
  editor, `panel-config.json`, the sign-in state and token files. A downloader
  login is only shown from a container whose game server is not running.
- `config.json` and `users.json` are kept on the manager volume. Copies older
  versions left in the game data folder are taken over once, only when they
  have the panel's format, and removed from the game data folder after the
  copy is checked, so the JWT secret and password hashes no longer end up in
  game backups. This also stops a migrated or freshly created stack from
  falling back into the setup wizard.
- No privilege escalation through account or role management: creating an
  account, changing its password or role and deleting it require all of that
  account's rights, and admin accounts can only be changed by admins. Roles
  only take catalog permissions the caller holds (`*` only for admins),
  system roles can only be changed by admins, the administrator role always
  keeps `*`, and role names are unique regardless of case.
- User listings and user create and update responses no longer include other
  modules' per-user data (TOTP secrets, pending TOTP secrets, backup-code
  hashes), which anyone with `users.view` could read before.
- The request log no longer records credentials: authorization, cookie and
  API key headers, the login's `Set-Cookie`, and tokens or tickets in URLs
  are written as `[redacted]`.
- WebSocket tickets are strictly bound: a ticket for a server only opens that
  server's scoped console, an unscoped ticket only the legacy sockets.
  Sockets opened with an API key close once the key is revoked or loses the
  server.
- The CSP no longer needs to allow the theme init script; it is an external
  file now.

**Fixed**
- Updating a webhook without sending `events` failed.
- Config changes saved through the panel (Discord bot, replay switch,
  integrations, auto-mod, web push, wiki) take effect immediately instead of
  after a restart.
- A damaged `players.json` is moved aside instead of being overwritten, and a
  player list that could not be read is never saved over the file.
- `roles.json` is written atomically and one write at a time, so concurrent
  first starts no longer collide.
- A failed save of scheduler settings reports an error instead of success.

**Upgrade notes**
- Re-create the stack with the new `docker-compose.yml`. The manager now
  mounts `${HOST_DATA_PATH}/instances` at `/opt/hytale-instances`; custom
  compose files need this mount, or the file-based pages of additional
  servers answer `409`. `STACK_NAME`, `HYTALE_IMAGE` and `WEBMAP_BIND` reach
  the manager, and the map ports are published on `WEBMAP_BIND` (default
  `0.0.0.0`, unchanged).
- Rebuild the game image. Additional servers created from an older image keep
  their absolute links until their container is re-created; the panel no
  longer follows them either way.
- If the log reports that a JWT secret was taken over from the game data
  folder and is the active one, replace it (all sessions sign in again).
- Accounts and API keys with a server list lose the panel-wide rights listed
  above, even if their role grants them.
- Event action rules only run while their creator may still use the target
  server, so rules of deleted or limited accounts stop running.
- The Discord bot only bridges the default server.
- Player data export and erasure act on one server; use `?allServers=true`
  for every server.
- API changes: `POST /api/servers` answers `201`, and `502`/`503` on
  failures; `status` and `image` can no longer be set and `pluginPort` is
  gone. Server-scoped routes for additional servers answer `403` while
  Multiserver is off, unknown server ids `404`, and pages whose files the
  panel cannot see `409`. World config routes now serve every server instead
  of answering `409` (`default_server_only`). `GET /api/servers/_default`
  needs `servers.list`. The config editor refuses links (`403`) and content
  that is not a string (`400`). Webhook payloads carry `serverId` and
  `serverName`.

### Security hardening: accounts, setup, files and outbound requests

Closes the remaining security findings of the 2026-10 review. No default
changes: where a fix could break a working setup, it comes with an option
that keeps the old behaviour. Rebuild the manager image and re-create the
stack (`docker compose up -d`). See **Upgrade notes** at the end of this
section.

**Accounts, sessions and API keys**
- API keys can no longer create keys beyond their own scopes: a key with
  `apikeys.manage` now grants at most what it holds itself (narrowed by its
  owner's current rights), not everything its owner may do. A key also cannot
  create a key that outlives it; without an expiry the new key inherits the
  creating key's expiry. `expiresAt` must be a date and scopes must be
  strings.
- API keys can no longer enrol, disable or regenerate the owner's two-factor
  authentication (`403 API_KEY_NOT_ALLOWED`).
- `PUT /api/auth/api-keys/:id/servers` is simulated in demo mode like the
  other demo writes.
- Sessions end with their account: access and refresh tokens of a deleted
  account are refused, also after a panel restart, and an account created
  again under the same name (panel, setup wizard, SSO or recovery CLI) never
  inherits the old sessions. Deleting an account revokes its API keys, and
  keys whose owner no longer exists stop working. `/api/auth/me` no longer
  reports admin rights for unknown accounts. Re-creating a just-deleted
  username no longer locks the new account out until a restart.
- Player data export and erasure have their own permissions,
  `players.export_data` and `players.erase_data` (admins only by default).
  Erasure now also removes the player's lines from the server's daily chat
  logs, and earlier names another player took over later no longer pull in
  that player's records.
- The panel logs a warning once when `TRUST_PROXY` does not match the
  requests it receives (trusted without a reverse proxy in front, or a proxy
  in front that is not trusted).
- `/api/health/permissions` requires sign-in, `settings.view` and access to
  every server, and checks the folders without writing test files into them.
  The permission banner only runs the check for such accounts.

**First-run setup**
- The setup no longer hands out secrets: `GET /api/setup/status` returns only
  language, download method, patchline and auto-update, never the admin
  password hash, the server password or store API keys.
- The setup seal fails closed: a damaged, unreadable or deleted
  `setup-config.json` or a missing `config.json` no longer reopens the
  unauthenticated setup endpoints on a finished panel (the log names the file
  to restore or delete). Setup actions wait until the startup migration has
  finished.
- When the startup migration has to write a damaged `setup-config.json` or
  `config.json` in the manager volume anew, it first keeps the old file as
  `<name>.corrupt-<time>` (mode 0600) and names it in the log; a file it
  cannot read or copy is left as it is.
- The setup wizard no longer resets the password and role of an existing
  account that has the chosen admin name; only the untouched account created
  from `MANAGER_USERNAME`/`MANAGER_PASSWORD` can still be replaced, as before.
- `setup-config.json` moved from the game server's data folder to the manager
  volume, once and automatically. Only the setup state and the first wizard
  choices are carried over; the admin password hash of an unfinished setup,
  network, store keys, server and automation settings are not. The panel
  self-backup now includes it.
- Taking over `config.json`/`users.json` that older versions wrote into the
  game server's data folder is hardened: the JWT secret is never taken over
  (`JWT_SECRET` stays in charge, or a new secret is generated), only the setup
  state is kept from `config.json`, and `users.json` is only taken over into
  an install that was already set up, never into a fresh one. Files that are
  not taken over are moved out of the data folder.
- Restoring an old game backup no longer brings `config.json`, `users.json`
  or `setup-config.json` back into the data folder.

**Files, uploads and backups**
- Mod and plugin uploads are checked before they are stored and are written
  atomically; scripts smaller than 512 bytes are no longer rejected.
- Mod downloads and mod/plugin uploads are streamed into a staging folder in
  the manager volume and checked there instead of being held in memory, so
  large or parallel transfers can no longer exhaust the manager's memory. The
  limits stay at 512 MB per download and 50 MB per upload; the folder is
  emptied at every start.
- A mod update no longer removes the installed version before the new one is
  downloaded; a failed download keeps the mod installed.
- The file manager hides the setup state file and the keys of the encrypted
  server login. In the server folder, the `universe` folder can no longer be
  deleted or moved, and world folders and world JSON files are read-only at
  any depth (change them on the Worlds page).
- Backups, world backups and panel self-backups create their archive file
  exclusively, so a link planted under the next backup name is never
  followed.
- The KyuubiSoft API plugin install replaces the jar atomically instead of
  copying through a possible link.
- The wiki scan and the mod list skip links in a server's mods folder.
- Saved player files and world files are read and written only inside the
  server's own folders, also when a link is swapped meanwhile.
- The scheduler no longer adopts another server's welcome rule named in its
  data file.

**Outbound requests and downloads**
- Outbound requests (webhooks, mod downloads, store and registry APIs, Web
  Push, off-site backup) go through one guard that checks every redirect hop,
  pins the connection to the checked address, opens a fresh connection per
  request, and enforces time and size limits. Cloud metadata addresses are
  never reachable.
- The private address list now covers IPv4-mapped IPv6, the whole IPv6
  unique-local range and further reserved ranges; NAT64, 6to4 and Teredo
  addresses are classified by the IPv4 address they carry, and local-use
  NAT64 counts as private. `ALLOW_INTERNAL_WEBHOOKS` is passed to the manager
  container.
- Mod downloads only use each store's own hosts (CurseForge CDN, Modtale,
  StackMart, GitHub). CurseForge downloads are checked against the stated
  SHA-1 and size, GitHub release assets against their SHA-256 digest and
  size. Registry entries may carry `sha256`/`size`.
- Web Push only accepts endpoints of the browsers' push services (more via
  `WEB_PUSH_EXTRA_HOSTS`). A subscription cannot be taken over or removed by
  another account. Sends time out after 10 seconds.
- The Discord bridge no longer lets in-game chat ping @everyone, @here, users
  or roles.

**Upgrade notes**
- Rebuild the manager image and re-create the stack. New options in
  `.env.example`: `WEB_PUSH_EXTRA_HOSTS`; `ALLOW_INTERNAL_WEBHOOKS` (default
  `false`, as before) now reaches the manager.
- Recommended: rotate `JWT_SECRET` and change panel passwords after
  upgrading. Game backups made by older versions may still contain the
  panel's `config.json`/`users.json` with the old secret and password hashes;
  treat those archives as sensitive.
- Roles that relied on `players.view`/`players.ban` for player data export or
  erasure (for example Moderator) need the new `players.export_data` /
  `players.erase_data`.
- A broken setup state no longer reopens the wizard. To run the setup again,
  delete `setup-config.json` in the manager volume or restore `config.json`;
  the log names the file.
- Webhooks: metadata addresses are always refused, also with
  `ALLOW_INTERNAL_WEBHOOKS=true`. Private targets that slipped through before
  (IPv4-mapped IPv6, unique-local IPv6 outside `fc00:`/`fd00:`, further
  reserved ranges) now need the option. At most 5 redirects are followed.
- API changes: API keys get `403 API_KEY_NOT_ALLOWED` on the 2FA change
  routes and `403` for keys beyond their own scopes or expiry; tokens of
  deleted accounts get `401 USER_DELETED`; setup errors answer `503`; Web
  Push answers `400` for unknown push hosts and `409` for another account's
  subscription.

### CI gates: blocking lint, infrastructure checks and image smoke tests

Nothing changes for a running panel; this round tightens what a pull request
has to pass.

**CI**
- ESLint now fails the build on errors, in the backend and the frontend.
  Both had a small backlog of errors (useless escapes, `let` that is never
  reassigned, intentional control characters in regular expressions, two
  stray semicolons); all are fixed or, where the code is right, allowed on
  the line with a reason. Warnings still pass.
- The frontend tests run in CI (they existed, but only ran locally).
- New `infra` job: shellcheck over every shell script, hadolint over both
  Dockerfiles (exceptions with reasons in `.hadolint.yaml`) and
  `docker compose config`, with and without `.env.example`.
- The image job no longer only builds: the server image must start Java and
  its start scripts must parse, and the manager image must come up and
  answer `/api/health`.
- Actions and tool images are pinned to a commit or digest instead of a
  moving tag; the tag stays in a comment next to it.

**Tests**
- The event-action tests waited a fixed 20 to 60 ms for a rule to run and
  failed on a busy machine, sometimes in the next test. The engine now keeps
  track of running dispatches (`eventActionsIdle()`), and the tests wait for
  exactly that.
- The tests with many parallel writers (accounts, 2FA, JSON store) get 30 s
  instead of 10 s, so a commit hook next to other work no longer times out.

**Fixed**
- Performance page: the free disk space read "Free" with a capital letter in
  the middle of the line, because the label shared its translation key with
  the heap view. It has its own key now (`performance.storageFree`).

### Interface, languages and documentation

A pass over the web interface and the docs: easier console, consistent
navigation and permissions, a working light theme with readable contrast,
complete translations, a new page for event actions, fewer requests, and
documentation that matches what the panel does. Rebuild the manager image.
See **Upgrade notes** at the end of this section.

**Console**
- Command history per server and account: arrow up and down, the last 100
  commands, kept in the browser and cleared on logout.
- Reading older lines no longer jumps back down; a "N new lines" button jumps
  to the end. The log can be downloaded as a text file.
- The connection state is visible: "Reconnecting (n of 5)" and a "Connect
  now" button once the quick retries are used up.

**Navigation and permissions**
- One page list drives the routes, the sidebar, the mobile bar and the command
  palette. A page is shown and opened with the same permission the panel
  checks for its data. Without it, a "No access" page appears instead of a
  silent jump to the dashboard.
- Users, Roles, Audit and Webhooks follow their view permission instead of the
  admin role (the API always checked that permission). Statistics needs
  `players.view`, the permission its data needs. The activity log stays hidden
  for accounts limited to some servers, because its entries are not yet split
  by server.
- Webhooks: add, test, enable/disable and delete need `webhooks.manage`;
  without it the URLs are masked.
- Command palette: translated, filtered by permission; stop and restart ask
  first and report the result.

**Event actions**
- New Event Actions page: create, edit, enable, disable, approve and delete
  rules, with templates (welcome and farewell messages, backups after a crash
  or a mod install, backup notice) and the warnings the panel already gives
  for risky rules. Buttons follow the account's permissions and servers.
- A rule created as disabled is now stored disabled right away.

**Look and accessibility**
- Light theme: no dark flash on load (the start-up script reads the theme the
  same way the settings do), and Mods, Worlds, Assets and Dashboard follow the
  theme instead of fixed grays. A CI check keeps the number of fixed grays
  from growing.
- Contrast reaches WCAG AA for white text on the primary orange, orange text,
  the light-theme status colors and secondary text; the hue is unchanged.
- Dialogs close with Escape, keep the focus inside and are labelled for
  screen readers; form labels belong to their fields; toasts are announced.
- The `lang` attribute is a valid language tag (`pt-BR`).

**Languages and messages**
- Security page fully translated, missing keys added, Brazilian Portuguese
  accents fixed, dates and numbers follow the panel language, plural forms
  where counts are shown. A CI check compares the three languages and the
  keys the code uses.
- API errors are shown in the panel language instead of "Request failed with
  status code …"; the setup message for a taken admin name and the push
  subscription errors are translated. After a forced sign-out the login page
  says why.
- The permission banner prints the fix command for the configured data
  folder, quoted.

**Performance and privacy**
- Language files load on demand: the main bundle shrinks from 584 kB to
  345 kB.
- The service worker no longer precaches the code editor and the setup
  wizard (4.4 MB to 1.8 MB); they are cached on first use.
- Dashboard and live map polling pause in a background tab and refresh when it
  is shown again; the live map only polls while its WebSocket is down. The
  header checks for the web map with one small request instead of loading the
  whole mod store.
- Inter and JetBrains Mono are served by the panel; nothing is loaded from
  Google anymore, and the content security policy no longer allows it.
- Removed unused components and the unused packages `xterm`,
  `xterm-addon-fit` and `zod`.

**Documentation**
- README (German and English) rewritten around the setup wizard, with a "Host
  path and contents" table and a new chapter "Advanced features": multiple
  servers and server access lists, SSO (Discord), API keys, `METRICS_TOKEN`,
  `HYTALE_IMAGE`, event actions, the recovery CLI, Web Push and
  `ALLOW_INTERNAL_WEBHOOKS`. "Upgrade to v2.0" and `docker attach` moved to an
  appendix.
- `docs/V3_API_CHEATSHEET.md` matches the routes again; endpoints that never
  existed are gone.
- `.env.example` documents `METRICS_TOKEN`; package versions and the README
  badge read 3.0.0 instead of 3.0.0-alpha.

**Fixed**
- `METRICS_TOKEN` reaches the manager container (`docker-compose.yml` did not
  pass it on).

**Upgrade notes**
- API: `GET`, `POST` and `PUT /api/webhooks` no longer return a webhook's
  `secret`; they return `hasSecret` instead. An update without `secret` keeps
  the stored one. Without `webhooks.manage`, `url` is masked.
- API: `POST /api/event-actions` accepts `enabled` (default `true`, as before).
- API: new error codes `ADMIN_NAME_TAKEN`, `PUSH_ENDPOINT_UNKNOWN` and
  `PUSH_SUBSCRIPTION_FOREIGN`; `/api/health/permissions` also reports
  `hostDataPath`; new route `GET /api/management/modstore/:modId/installed`.
- Custom roles with `users.view`, `roles.view`, `audit.view` or `webhooks.view`
  now see those pages; check your roles if that is not wanted.

### New features

- **Update Center** (`/updates`): a dedicated view over the native Hytale update
  system — check/download/apply/cancel with live state, patchline + auto-apply
  settings, an **update history** log, and **JAR rollback** (the server JAR is
  snapshotted before each apply; a bad release can be reverted with a restart).
- **Scheduled console commands**: run any whitelisted command automatically,
  daily at set times or every N minutes, with run-now and next/last-run display.
  Re-validated against the console whitelist before every run.
- **Storage / disk monitor**: a Performance-page panel showing filesystem
  total/used/free plus a per-category breakdown (worlds, backups, server,
  assets, mods, plugins) so you can see what's filling the disk. (The watchdog
  already alerts on low disk.)
- **Per-world management**: backup/restore/upload individual worlds, world seed
  display, and chunk pre-generation with live progress. (The `/pregen` command
  set is assumed pending Hytale finalizing it; it degrades to "unsupported"
  cleanly.)
- **Mod compatibility check**: warns before installing a mod built for a
  different server version (from declared registry metadata or a probed JAR
  manifest), with a badge in the store and a pre-install confirmation.
- **GDPR / DSGVO player data**: export everything the panel stores about a
  player as JSON, and erase it (right to be forgotten), from the player profile.

### Hardening

- Shell-escape the config-derived paths interpolated into `execInContainer`
  shell commands (asset extraction, patchline file delete, downloader probe) —
  not exploitable before, but no longer fragile.
- Resolve two pre-existing `no-case-declarations` ESLint errors.

### Security

- **Setup-gate bypass via path casing (critical)**: Express matched route mounts
  case-insensitively while the post-setup seal compared `req.path` against the
  lowercase `/api/setup`. `POST /API/setup/server/start`, `GET /API/setup/server/logs`
  (raw logs that can contain OAuth device codes) and the Hytale-auth endpoints
  were therefore reachable unauthenticated after setup — and the same trick
  skipped the CSRF origin check on `/API/...`. Fixed by enabling
  `case sensitive routing` and lower-casing the seal comparison.
- **Privilege escalation / RCE via `config/write` (high)**: `/api/management/config/{read,write}`
  validated only the root boundary, not the deny-list, so a non-admin holder of
  `config.edit` (the built-in **Operator** role) could overwrite `HytaleServer.jar`
  (code execution on next restart) or read `auth.enc`. Both routes now enforce the
  file-manager deny rules (JAR, `auth.enc`, `config.json`, `users.json`, `*.key`/`*.pem`).
- **Unauthenticated player-location WebSocket (high)**: `/api/players/locations/ws`
  streamed live player UUIDs + world coordinates to anyone who could reach the
  panel — no token, no permission. It now requires a WS ticket (or access token)
  and `players.view`, matching the console WS; the live-map client uses a
  single-use ticket so no access token rides in the URL.
- **Mod-download SSRF / path hardening (medium)**: mod/asset downloads now
  SSRF-check the URL and every redirect target (rejecting localhost/metadata/RFC1918),
  cap redirects, and reduce the download filename to a safe `.jar`/`.zip` basename
  so a malicious registry entry can't write outside the mods directory.
- **Metrics token timing (low)**: the static `METRICS_TOKEN` is compared with
  `crypto.timingSafeEqual` instead of `===`.

### Fixed

- **Admin shown as a permission-less "viewer" after F5 (root cause)**: in
  production, `getUserPermissions()` resolved an admin purely through
  `roles.json` — so if that file no longer contained a cleanly-resolvable
  `admin`/`Administrator` role (edited via the Roles UI, a migration, or a bad
  merge) a real admin fell through to an empty permission set and the UI
  rendered them as a viewer with nothing available; the identity re-sync then
  persisted that empty set across reloads. The built-in `admin` role now always
  resolves to full access (`['*']`), mirroring the demo-mode shortcut, and
  `/api/auth/me` returns `['*']` for the env-bootstrap admin instead of an empty
  list. The client also never downgrades to an empty permission set from a
  questionable `/me` response. Regression-tested.
- **Stuck as a "viewer" / had to delete cookies to log in**: role and permissions
  were cached at login and never refreshed, while the cookie-based silent token
  refresh kept the session alive for the cookie's 7-day life. After a role change
  (or a degraded first login) the UI was pinned to outdated/empty permissions —
  looking like a read-only viewer — and the navigation guard blocked reaching
  `/login`, so deleting the `kp_refresh` cookie was the only escape. Now the app
  **re-syncs identity from `/me` on every start and tab re-focus** (permissions
  always match the server), the **logout button and forced logout clear the
  server-side refresh cookie** (it no longer lingers to silently revive a dead
  session), and `POST /api/auth/logout` clears the cookie even without a valid
  token so a client can always escape a wedged session.
- **"Logged in but session dead" after returning to an idle tab**: the UI rendered
  the cached login state from localStorage while the 15-minute access token behind
  it had long expired. A new session guard validates/refreshes the token on app
  start, on tab-visible/focus/online and on a slow interval, and logs out cleanly
  (with a message on the login screen) when the server rejects the refresh.
- **Refresh stampede on tab wake**: concurrent 401s each fired their own
  `/api/auth/refresh`, tripping the 10/min rate limit and force-logging users out
  although their refresh token was valid. All callers now share a single-flight
  refresh promise; transient refresh failures (network blip, panel restart, 429)
  no longer end the session — only an explicit 400/401/403 from the server does.
- **Refresh cookie silently dropped on HTTP + `TRUST_PROXY=true`**: the `kp_refresh`
  cookie was unconditionally marked `Secure` when `TRUST_PROXY` was on, so browsers
  reaching the panel over plain HTTP (LAN IP, proxy bypass) never stored it —
  causing forced logouts after every access-token expiry. The flag now follows the
  actual (proxy-resolved) connection scheme via `req.secure`.
- **Setup wizard wiped `users.json`**: finalizing setup overwrote the whole user
  store with just the wizard admin — deleting the `.env`-bootstrapped admin and any
  other accounts, and silently invalidating the `MANAGER_PASSWORD` credentials.
  The wizard admin is now MERGED into the existing store (same username → password
  updated + sessions invalidated; other accounts kept).
- The `setupApiClient` had no 401/refresh response interceptor at all.
- `users.json` bootstrap no longer mints a broken account when
  `MANAGER_USERNAME`/`MANAGER_PASSWORD` are empty; startup now logs which
  credential source is active (users.json vs env) so "changed .env password has
  no effect" stops being a mystery.

### Added

- **Password reset / admin recovery from Docker** — you can now reset a panel
  password (or recover a locked-out account) directly via the container, no
  database surgery required:

  ```bash
  # Reset a password (prints a freshly generated secure password)
  docker exec -it hytale-manager node dist/cli.js reset-password admin
  # …or set your own
  docker exec -it hytale-manager node dist/cli.js reset-password admin 'My-New-Pass123'
  ```

  The full **admin-recovery CLI** (`node dist/cli.js` inside the manager
  container) also provides: `auth-status` (setup state, which credential
  source is active, user list), `list-users`, `create-admin <user> [pw]`, and
  `disable-2fa <user>` for a lost authenticator. A reset invalidates the
  account's existing sessions and applies immediately (no restart). It works
  with `docker exec` even while the panel is down and preserves `users.json`
  ownership/mode when run as root. With a custom `STACK_NAME` the container is
  named e.g. `hytale-prod-manager`; Docker Compose works too
  (`docker compose exec manager node dist/cli.js …`). Documented in README and
  `.env.example`.

- **Clearer credential model** — `MANAGER_USERNAME`/`MANAGER_PASSWORD` from the
  environment are only used **once**, to create the admin account on first
  start. After that the password lives in `users.json` and is changed via the
  panel or the `reset-password` CLI above — editing `MANAGER_PASSWORD` in
  `.env` has no effect on an existing install (this previously caused "my
  configured password doesn't work" confusion).

### Earlier in 3.0.0 (written up 2026-06-01): new operator features, reliability hardening & DR

Builds on `3.0.0-alpha` with a wave of operator-facing features and a focused
reliability/security/disaster-recovery hardening pass. Every change is type-checked
(`tsc`/`vue-tsc`), the backend suite is green (87 tests), and the frontend builds
clean with full en/de/pt_br i18n parity.

#### New operator features

- **Performance history charts**: an in-memory ring buffer samples TPS/MSPT (from
  the plugin's `server_tick` events) plus container CPU/RAM and renders
  dependency-free inline SVG line charts on the Performance page (survives reloads,
  ~1h window). New `GET /api/server/perf-history`.
- **Playtime tracking + leaderboard**: per-player session tracking (`play_sessions`)
  with a leaderboard view and per-player totals.
- **Crash report capture**: the watchdog snapshots a container log tail on every
  detected crash into `crash_reports`, surfaced in a new Crashes view with an
  expandable log.
- **Player profiles**: a per-player page with staff notes (CRUD) and a punishment
  timeline, reachable from the Players list.
- **Chat auto-moderation** (off by default): reacts to in-game chat and enforces
  banned words, link blocking, excessive caps, max length and anti-spam flood —
  applying warn / mute / kick via the existing plugin-or-console path.
- **Discord 2-way chat bridge**: the existing bot is now fully configurable from
  the UI (token/channel/guild, redacted token) and restarts live on save — no panel
  restart. In-game ↔ Discord mirroring plus `/status` and `/players` slash commands.
- **Off-site backups** to any S3-compatible store (AWS S3, Backblaze B2, Cloudflare
  R2, Wasabi, MinIO): native AWS SigV4 signing with **no SDK dependency**, streamed
  from disk; auto-upload on backup + a "Test connection" button.
- **PWA web-push notifications**: panel alerts (crashes, backups, updates, …) are
  delivered to subscribed devices even with the tab closed; VAPID keys auto-generated,
  per-device subscribe/test, off by default.
- **JVM / startup tuning from the UI**: edit heap (`-Xms`/`-Xmx`) and extra JVM/server
  arguments in Settings, persisted via the existing `panel-config.json` channel and
  applied on the next server restart (no container recreation).
- **Live inventory editing**: give items to / clear a player's inventory directly
  from the Avatar & Inventory view (permission-gated; uses the plugin-or-console path).
- **Drag-and-drop mod/plugin upload**: drop files anywhere on the Mods page; reuses
  the existing upload handler, scoped + permission-aware, with a full-window overlay.
- **Mobile bottom navigation**: a phone-friendly bottom bar (hidden at `lg+`) for the
  most-used destinations, plus assorted responsive fixes.

#### Reliability & disaster recovery

- **Docker API timeouts**: every one-shot Docker call (inspect/stats/start/stop/
  restart/logs/exec) is raced against a timeout so a hung daemon can no longer freeze
  operator requests.
- **Panel self-backup**: backups now also capture a consistent online snapshot of the
  manager's own state (`panel.sqlite` + config/users/servers JSON) into a `_panel/`
  subdir and off-site — a manager-volume loss is now recoverable.
- **Restore hardening**: pre-swap archive integrity check (`tar -tzf`), disk-space
  preflight, empty-extraction guard, and a boot-time sweep of orphaned restore staging
  dirs; clearer disk-full messages.
- **Schema migration framework**: a `schema_migrations` table + versioned runner
  replaces ad-hoc `CREATE TABLE IF NOT EXISTS`, so future schema changes apply
  deterministically across installs (existing schema becomes the idempotent v1 baseline).
- **Data-retention sweeps**: a daily job prunes `audit_events`, `notifications`,
  `crash_reports` and `webhook_deliveries` by age (the previously orphaned audit-prune
  is now wired); `play_sessions` are kept for the leaderboard.
- **TPS & disk-space watchdog alerts**: in addition to memory, the watchdog now emits
  `server.alert` on low TPS (server lag) and low free disk, into the existing
  notification/webhook pipeline. Env-tunable thresholds.

#### Security & quality

- **File-manager upload magic-byte validation**: uploads with a known binary/archive
  extension must match the format's signature (mods/plugins already did this).
- **Tests for the security perimeter**: `requirePermission`/effective-permission
  resolution (incl. the API-key scope ∩ owner-rights rule), the migration runner, and
  upload magic-byte checks — suite now at 87 passing.
- **Console reliability fix**: command failures (permission denied, validation, server
  down) and "not connected" are now surfaced in the terminal instead of vanishing
  silently; a closed socket triggers a reconnect and the typed command is preserved.
- **Accessibility**: a skip-to-content link and a `prefers-reduced-motion` baseline.
- **Performance**: native off-screen virtualization (`content-visibility`) for the
  console log, player rows and asset/file lists.

#### Notable bug fixes

- Asset Explorer surfaces the real unzip/permission/disk error instead of a bare
  "code 50".
- Live map heatmap reactivity + correct ping unit (µs→ms); WebMap iframe CSP relaxed
  to load Leaflet from external CDNs.
- "Update available" no longer flaps when the installed version is the newest
  (date-stamped releases with a hash suffix are recognized).
- Multi-mod upload, command-help links and live-map wiring fixed.

#### Plugin

- **KyuubiSoft API plugin** bumped through v1.4.x for the 2026-05 Hytale ECS API
  (older builds no longer compile against the current `HytaleServer.jar`).

## [3.0.0-alpha] - 2026-05-31 - Platform standards, Hytale-API plugin & system review

### Platform features (shipped; previously tracked as "V3 roadmap")

- **2FA / TOTP** with single-use backup codes, **REST API keys** with scopes, **Audit log** (SQLite), **Webhook engine** (Discord/Slack/generic, retried delivery), **Notifications center**, **OIDC/SSO** (Discord), **File manager** (Monaco), **Multi-server registry** with per-server scoping, **Live player map**, **Replay recorder**, **Auto-Wiki**, **Prometheus metrics**.

### New in this release

- **Watchdog**: detects unexpected server stops (crashes), optional auto-restart with a crash-loop guard (`WATCHDOG_AUTO_RESTART`), and memory-threshold alerts — all via the EventBus (webhooks/notifications).
- **Punishment history**: durable SQLite record of bans/kicks/mutes; **temp-bans / temp-mutes** with automatic expiry; per-player history API.
- **Event-Action engine**: bind console commands / announcements / backups to panel events (e.g. broadcast on `player.joined`, backup on `server.crashed`).
- **Public status page** (`/status`, `/api/public/status`): opt-in, unauthenticated read-only server status.
- **Live player list** now sourced from the KyuubiSoft plugin API when available (log-scraping is the fallback).
- **KyuubiSoft API plugin v1.4.3**: rebuilt against the 2026-05 Hytale server API (older builds no longer compiled); native player actions, real TPS/health/gamemode, real ping, bearer-auth + CORS.

### Security & correctness (system review 2026-05; see `docs/SYSTEM_REVIEW_2026-05.md`)

- Setup router sealed after completion; HTTP console enforces per-command permission + whitelist; SSO no longer leaks tokens in the URL; webhook delivery re-checks resolved IPs (SSRF/DNS-rebind); WS command auth is server-scoped; TOTP replay protection; constant-time login; user-create role-subset guard; API keys bound to current owner rights; restore is non-destructive with rollback; multi-server `serverId` threaded through player/console actions.
- Build/tooling: `vue-tsc` upgraded to 2.x (the 1.x line crashed on TS 5.x, so the frontend had never been type-checked); Docker images build from lockfiles via `npm ci`; healthcheck is `SERVER_JAR`-aware; manager `depends_on: service_started` (fixes a fresh-install chicken-and-egg).

## [2.2.0] - 2026-05-19 - Security, Robustness & Hytale Early Access Alignment

### Existing-installation support

- **Adopt a running Hytale server**: a new `existing` download method skips the OAuth + multi-GB download when a server JAR, Assets.zip and (optionally) worlds are already present at `/opt/hytale/server`. The setup wizard auto-detects this via `GET /api/setup/detect-existing` and shows a banner offering to keep the on-disk install.
- **Non-destructive finalize**: when `downloadMethod === 'existing'`, `finalizeSetup()` treats the existing `config.json` as the source of truth — `ServerName`, `MOTD`, `MaxPlayers`, `Whitelist`, `AllowOp`, `Defaults.GameMode` and `ViewRadius` are only filled from wizard input when the existing config doesn't already have them. The `Password` field still honors an explicit value entered in the wizard (e.g. rotate during onboarding) but defers to the existing one when left blank. Worlds under `universe/` are never touched.


### Security

- **bcrypt** replaces `bcryptjs` (native binding, no longer blocks the event loop under password hashing load)
- **WebSocket tickets** are atomically check-and-deleted on first verify, closing a small race where two parallel `/api/console/ws` upgrades could share the same single-use ticket
- **Refresh tokens** now carry `tokenVersion`; `/api/auth/refresh` rejects refresh tokens whose version diverges from the user record, so password and role changes invalidate refresh tokens too
- **CSRF middleware** stops waving through requests with missing `Origin` AND `Referer`. Wildcard CORS now requires explicit `CORS_ALLOW_WILDCARD=true` opt-in instead of silently disabling CSRF protection
- **Granular console permissions**: dangerous commands (`/op`, `/ban`, `/stop`, `/give`, ...) now require `console.execute.admin`. Plain `console.execute` is enough for `/say`, `/help`, `/list`, etc.
- **DOMPurify-sanitized** changelog modal — CurseForge/Modtale HTML is sanitized before `v-html`
- **Drop unused `NET_BIND_SERVICE`** capability from the hytale container (UDP/5520 and WebMap ports are unprivileged)

### Robustness

- **Backup operations are serialized** in-process (and `scripts/backup.sh` uses `flock(1)` for cross-process safety) so concurrent create/restore/delete requests can't corrupt each other's tarball or race the retention cleanup
- **Pre-restore backup** is inlined in `restoreBackup` so it doesn't deadlock the new lock
- **`docker-compose`** now waits for the game container's healthcheck before booting the manager (`depends_on.condition: service_healthy`)
- **Manager Dockerfile** installs the native build toolchain for bcrypt's postinstall, then strips it from the final layer
- **Shell scripts** set `pipefail` (errexit and nounset stay off on purpose; restart-loop relies on capturing java exit codes, several env vars are optional)
- **Plugin events** from the KyuubiSoft API plugin are now validated at runtime against Zod schemas. Contract drift surfaces as a loud warning instead of silently feeding bad data into chat logs and death tracking

### Added

- **`HytaleServerAPI` adapter** (`services/hytaleAdapter.ts`) — stable façade over the plugin transport with version-aware capability flags (`supportsNativeUpdates`, `supportsServerBrowser`, `configFormat`, `minJavaVersion`). Ready to grow a second adapter once Hytale ships native HTTP/RPC endpoints
- **Logout messages** flow through a Pinia action (`logoutMessage` / `consumeLogoutMessage`) instead of a `sessionStorage` tunnel between API client and Login view
- **Frontend safe-html helper** (`utils/safeHtml.ts`) using DOMPurify with a strict tag/attribute allowlist and an `afterSanitizeAttributes` hook that forces `target="_blank" rel="noopener noreferrer nofollow"` on anchors

### Fixed

- `User` interface in the frontend used a hardcoded role union; replaced with `roleId: string` to match the custom-role-aware backend, eliminating several `as any` casts in `Users.vue`

### Repo hygiene

- Untracked `EasyWebMap-v1.0.9.jar`, `hytale-server-files.zip`, `server-files2401.zip` (~209 MB of binaries that don't belong in git; `.gitignore` already excluded them but the originals were checked in before the rule landed). Distribute these via releases / object storage; the entrypoint downloads them on first run

## [2.1.4] - 2026-02-19 - Design Overhaul & UX Improvements

### Added

- **Icon Component**: Reusable SVG icon system extracted from Sidebar, supports all panel icons with consistent sizing and styling
  - Location: `manager/frontend/src/components/ui/Icon.vue`

- **ConfirmDialog Component**: Reusable confirmation dialog for destructive actions with danger/primary variants
  - Applied to: Whitelist remove/unban, Permissions delete, Backup restore, Settings auth reset, Console clear
  - Location: `manager/frontend/src/components/ui/ConfirmDialog.vue`

- **Toast Notification System**: Non-blocking success/error/info feedback
  - Composable: `manager/frontend/src/composables/useToast.ts`
  - Component: `manager/frontend/src/components/ui/ToastContainer.vue`

- **Dashboard Banner**: New dashboard banner component for announcements
  - Location: `manager/frontend/src/components/dashboard/DashboardBanner.vue`

- **Performance Pause/Resume**: Live metrics polling can now be paused and resumed

### Changed

- **Dashboard**: Major layout redesign with improved status cards, quick actions, and cleaner structure
- **AvatarInventory**: Complete Hytale-style inventory redesign with neutral dark theme colors
- **Sidebar**: Consolidated and refactored with hover effects and extracted Icon component
- **Header**: Updated design with improved layout
- **Design Consistency**: Unified styling across all 16 views (ActivityLog, Assets, Backups, Configuration, Dashboard, Login, Mods, Performance, Permissions, Players, Scheduler, Settings, Statistics, Users, Whitelist, Worlds)
- **PluginBanner**: Replaced hardcoded Tailwind colors with design token classes (status-error, status-success, etc.)
- **Scheduler**: Replaced custom modal implementation with reusable Modal component, translated category labels
- **Performance**: Improved grid layout (5-col → 4-col) for better card distribution

### Fixed

- **Users.vue**: ConfirmDialog now uses `:show` instead of `v-model:open`
- **Player Name Updates**: Fixed backend player name tracking in `players.ts`
- **Scheduler**: Fixed `t` variable shadowing i18n function in filter callback
- **Performance**: Added `isMounted` guard to prevent state updates after component unmount
- **Dashboard**: Optimized initial refresh timing (2000ms → 500ms + 3000ms follow-up)

### Internationalization

- **Complete i18n Coverage**: Replaced all hardcoded strings across all views
- **~22 new translation keys** added to English, German, and Brazilian Portuguese
- New keys include: confirm dialogs, tooltips, categories, status messages, accessibility labels
- Location: `manager/frontend/src/i18n/{en,de,pt_br}.json`

## [2.1.3] - 2026-01-27 - CurseForge Integration & Unified Mod Updates

### Added

- **CurseForge Integration**: Full CurseForge API support for Hytale mods
  - Browse and search CurseForge mods directly from the panel
  - Install mods with one click via CurseForge API
  - Game ID 70216 for Hytale-specific mods
  - Sort by popularity, downloads, name, or release date
  - View mod details, descriptions, and download counts
  - Location: `manager/backend/src/services/curseforge.ts`

- **CFWidget Integration**: Alternative CurseForge access via CFWidget proxy
  - Free API access without CurseForge API key
  - Manual mod tracking via CurseForge URL or slug
  - Wishlist feature to track mods before installing
  - Automatic update checking for tracked mods
  - CDN download URL construction for reliable downloads
  - Location: `manager/backend/src/services/cfwidget.ts`

- **Unified Mod Update System**: Centralized update tracking from all sources
  - Aggregates updates from: CFWidget, CurseForge API, Modtale, StackMart, ModStore
  - New endpoint `/api/management/mods/all-updates` for unified status
  - Dashboard shows all available updates with source badges
  - Mods tab displays update badges inline with each mod
  - Color-coded source indicators (orange for CurseForge, cyan for Modtale, etc.)
  - Location: `manager/backend/src/services/unifiedUpdates.ts`

- **CurseForge Tab**: New tab in Mods & Plugins page
  - API status indicator (online/offline)
  - API key configuration via settings dialog
  - Search with debounced input
  - Pagination support for large result sets
  - Install/uninstall buttons with progress indicators
  - Installed version tracking
  - Location: `manager/frontend/src/views/Mods.vue`

- **Updates Tab**: Manual mod tracking via CFWidget
  - Track any CurseForge mod by URL or slug
  - Wishlist mode for mods not yet installed
  - Check for updates manually or automatically
  - Install updates directly from the panel
  - Untrack mods when no longer needed
  - Location: `manager/frontend/src/views/Mods.vue`

- **New API Endpoints**:
  - `GET /api/management/curseforge/status` - CurseForge API status and configuration
  - `GET /api/management/curseforge/search` - Search CurseForge mods
  - `POST /api/management/curseforge/install/:modId` - Install mod from CurseForge
  - `DELETE /api/management/curseforge/uninstall/:modId` - Uninstall CurseForge mod
  - `GET /api/management/curseforge/installed` - List installed CurseForge mods
  - `PUT /api/management/curseforge/apikey` - Configure CurseForge API key
  - `GET /api/management/modupdates/status` - CFWidget tracked mods status
  - `POST /api/management/modupdates/track` - Track a mod via CFWidget
  - `DELETE /api/management/modupdates/untrack/:filename` - Untrack a mod
  - `POST /api/management/modupdates/check` - Check all tracked mods for updates
  - `POST /api/management/modupdates/install/:filename` - Install/update tracked mod
  - `GET /api/management/mods/all-updates` - Unified updates from all sources
  - Location: `manager/backend/src/routes/management.ts`

- **Translations**: Full localization for CurseForge and update features
  - English, German, and Brazilian Portuguese
  - CurseForge tab labels, buttons, and status messages
  - Update tracking dialogs and error messages
  - Source badges and update notifications
  - Location: `manager/frontend/src/i18n/{en,de,pt_br}.json`

### Changed

- **Dashboard Mod Updates**: Now shows updates from all sources (not just CFWidget)
  - Unified update display with source indicators
  - Click redirects to Mods tab for updating
  - Shows update count badge in sidebar

- **Sidebar**: Removed standalone "Mod Updates" menu item
  - Updates are now integrated into "Mods & Plugins" tab
  - Cleaner navigation with fewer menu items

### Fixed

- **CFWidget Download URLs**: Fixed download failures due to website URLs
  - CFWidget returns website URLs, not CDN download URLs
  - Added `constructDownloadUrl()` to build proper CurseForge CDN URLs
  - Format: `https://mediafilez.forgecdn.net/files/{first4}/{remaining}/{filename}`
  - Location: `manager/backend/src/services/cfwidget.ts`

- **CurseForge Game ID**: Fixed showing Minecraft mods instead of Hytale
  - Changed from game ID 432 (Minecraft) to 70216 (Hytale)
  - Location: `manager/backend/src/services/curseforge.ts`

### Technical Details

The CurseForge integration supports two access methods:

1. **CurseForge API** (requires API key):
   - Full search and browse capabilities
   - Direct mod installation
   - File version selection
   - Higher rate limits

2. **CFWidget** (free, no API key):
   - Manual tracking by URL or slug
   - Update checking for tracked mods
   - Wishlist feature for future installs
   - Lower rate limits but no registration required

Unified update tracking aggregates from:
- CFWidget (manually tracked mods)
- CurseForge API (installed via API)
- Modtale (community mod platform)
- StackMart (resource marketplace)
- ModStore (built-in mod repository)

## [2.1.2] - 2026-01-25 - HTTP Support & Console Spam Fixes

### Added

- **Prefabs Volume Mount**: Added prefabs folder to Docker volume configuration
  - Game server: read-write access at `/opt/hytale/prefabs`
  - Manager: read-only access for asset browsing
  - Location: `docker-compose.yml`

- **Configurable Server JAR**: Support for alternative launchers like Hyinit
  - New env variable `SERVER_JAR` (default: `HytaleServer.jar`)
  - Example: `SERVER_JAR=Hyinit-0.1.0-pre1.jar`
  - Startup validation with clear error if JAR not found
  - AOT cache only used with default HytaleServer.jar
  - Location: `scripts/start-server.sh`, `docker-compose.yml`, `.env.example`

- **Custom Start Parameters**: Flexible server and JVM configuration
  - `EXTRA_SERVER_ARGS`: Additional arguments passed to server JAR
  - `EXTRA_JAVA_ARGS`: Additional JVM arguments for advanced tuning
  - Location: `scripts/start-server.sh`, `docker-compose.yml`, `.env.example`

### Fixed

- **White Page / ERR_SSL_PROTOCOL_ERROR on HTTP**: Fixed HSTS header breaking plain HTTP deployments
  - Helmet sent `Strict-Transport-Security` by default, even over HTTP
  - Browser cached HSTS and force-upgraded all asset requests to HTTPS → white page
  - HSTS now only enabled when `TRUST_PROXY=true` (behind HTTPS reverse proxy)
  - Location: `manager/backend/src/index.ts`

- **HTTP Connection Support**: Panel now clearly supports both HTTP and HTTPS deployments
  - Updated CORS_ORIGINS error messages to show HTTP examples (e.g., `http://your-ip:18080`)
  - Users no longer confused that HTTPS is required
  - Location: `manager/backend/src/config.ts`

- **API Plugin Console Spam**: Removed excessive logging that spammed console
  - Removed `console.log` in `getPluginHost()` that logged on every API request
  - Location: `manager/backend/src/services/kyuubiApi.ts`

- **HytaleAuth Debug Logging**: Reduced verbose debug output
  - Removed 6 excessive `console.log` statements for auth operations
  - Error logging preserved for actual failures
  - Location: `manager/backend/src/services/hytaleAuth.ts`

- **KyuubiAPI Plugin Console Spam** (Plugin v1.2.2)
  - Removed WebSocket client connect/disconnect logging
  - Removed player connect/disconnect logging
  - Events still broadcast to panel, just no console output
  - Location: `plugins/kyuubisoft-api/`

- **Asset Extraction Failed**: Fixed `unzip exited with code 1` error
  - `unzip` package was missing from Manager container
  - Added `unzip` to Dockerfile dependencies
  - Location: `manager/Dockerfile`

- **Wrong UID in Permission Error Messages**: Fixed incorrect chown commands
  - Error messages showed `1001:1001` or `1000:1000` instead of `9999:9999`
  - Container runs as UID 9999, so permission fix commands must use that UID
  - Location: `index.ts`, `systemCheck.ts`, `PermissionBanner.vue`

### Changed

- **KyuubiAPI Plugin Version**: 1.2.1 → 1.2.2
  - Updated pre-built JAR: `manager/backend/assets/plugins/KyuubiSoftAPI-1.2.2.jar`
  - Updated `PLUGIN_VERSION` constant in `kyuubiApi.ts`

## [2.1.1] - 2026-01-24 - Performance Metrics & Bug Fixes

### Added

- **Advanced Performance Metrics** (KyuubiAPI Plugin 1.2.1)
  - TPS Tracking: Current, Average, Min, Max (60 second window)
  - MSPT: Milliseconds per tick with trend analysis
  - JVM Details: Heap, Non-Heap, Memory Pools breakdown
  - Threads: Current, Daemon, Peak thread counts
  - GC Stats: Collections count per garbage collector
  - Session Stats: Player joins/leaves since server start
  - Players per World: Real-time breakdown by world
  - Location: `plugins/kyuubisoft-api/`, `manager/frontend/src/views/Performance.vue`

- **Prometheus Metrics Endpoint** (KyuubiAPI Plugin)
  - Endpoint: `/metrics` for Prometheus/Grafana integration
  - Includes all server metrics in Prometheus format
  - Location: `plugins/kyuubisoft-api/src/main/java/com/kyuubisoft/api/metrics/`

- **EasyWebMap Config Auto-Fix**
  - `ensureEasyWebMapConfig()` function to fix port after mod startup
  - Automatically corrects httpPort if mod creates default config
  - Called 10 seconds after server restart during setup
  - Location: `manager/backend/src/services/modStore.ts`

- **MaxPlayers Fallback** (Dashboard)
  - When KyuubiAPI plugin unavailable, reads MaxPlayers from config.json
  - Uses quick-settings API as fallback source
  - Location: `manager/frontend/src/composables/useServerStats.ts`

### Fixed

- **KyuubiAPI Plugin: MaxPlayers was hardcoded to 100**
  - Now reads actual `MaxPlayers` value from server config.json
  - Location: `plugins/kyuubisoft-api/src/main/java/com/kyuubisoft/api/handlers/ServerHandler.java`

- **EasyWebMap Config Not Created**
  - External mod registry was overwriting built-in configTemplate
  - Registry merge now preserves configTemplate/configPath from built-in
  - Added extensive debug logging for config creation
  - Location: `manager/backend/src/services/modStore.ts`

- **Container Name Resolution**
  - Added `STACK_NAME` as fallback for `gameContainerName`
  - Simplified plugin host resolution in kyuubiApi.ts and pluginEvents.ts
  - Fixes issues with multiple server stacks
  - Location: `manager/backend/src/config.ts`, `manager/backend/src/services/kyuubiApi.ts`

- **Setup Wizard Timing Issues**
  - Increased server restart delay from 1s to 3s
  - Added 500ms filesystem sync delay after config writes
  - Added config file verification after write
  - Location: `manager/backend/src/services/setupService.ts`

### Changed

- **KyuubiAPI Plugin Version**: 1.2.0 → 1.2.1
- **Debug Logging**: Added extensive logging for mod installation and config creation

## [2.1.0] - 2026-01-24 - Native Update System

### Added

- **Native Hytale Update System Integration**: Full support for Hytale's native update mechanism (24.01.2026+)
  - Exit Code 8 restart loop in `start-server.sh` for automatic update restarts
  - Updater volume mount (`/opt/hytale/server/updater`) for staged update persistence
  - UpdateConfig management via panel Configuration page
  - Location: `start-server.sh`, `docker-compose.yml`, `Configuration.vue`

- **UpdateConfig UI**: Complete configuration interface for native updates
  - Enable/disable update checking
  - Check interval configuration (1 hour, 6 hours, 12 hours, 24 hours)
  - Player notification toggle when updates are available
  - Patchline selection (release/pre-release)
  - Backup options before update (full backup, config-only backup)
  - Auto-apply mode (disabled, when empty, scheduled)
  - Auto-apply delay configuration (1-30 minutes)
  - Location: `manager/frontend/src/views/Configuration.vue`

- **New Features Banner**: Dashboard notification for panel updates
  - Displays after panel update when new features are available
  - Lists new features with descriptions
  - Quick-configure button to navigate to settings
  - Dismissible banner that remembers user preference
  - Location: `manager/frontend/src/views/Dashboard.vue`

- **Panel Version Tracking**: Automatic version detection and migration
  - `CURRENT_PANEL_VERSION` constant for version tracking
  - `VERSION_FEATURES` mapping for feature announcements
  - `checkPanelVersionAndFeatures()` for update detection
  - `migrateUpdateConfig()` for existing installation upgrades
  - Location: `manager/backend/src/services/migration.ts`

- **New API Endpoints**:
  - `GET /api/config/update` - Retrieve current UpdateConfig
  - `PUT /api/config/update` - Save UpdateConfig changes
  - `GET /api/new-features` - Get new features status for banner
  - `POST /api/new-features/dismiss` - Dismiss the new features banner
  - Location: `manager/backend/src/routes/server.ts`

- **Setup Wizard Integration**: New servers get UpdateConfig automatically
  - `finalizeSetup()` now writes UpdateConfig to server config.json
  - Uses setup wizard patchline and autoUpdate preferences
  - Location: `manager/backend/src/services/setupService.ts`

- **Translations**: Full localization for native update system
  - English, German, and Brazilian Portuguese translations
  - Dashboard new features banner texts
  - Configuration UpdateConfig labels and descriptions
  - Location: `manager/frontend/src/i18n/{en,de,pt_br}.json`

- **Console Command**: Added `/update` to allowed game commands whitelist
  - Location: `manager/backend/src/utils/sanitize.ts`

### Changed

- **Docker Compose**: Added updater volume for staged update persistence
  - New volume: `${HOST_DATA_PATH:-/opt/hytale}/updater:/opt/hytale/server/updater`

- **Start Script**: Implemented Exit Code 8 restart loop
  - Server automatically restarts when update is staged
  - 2-second delay between restart cycles
  - Proper exit code propagation for non-update exits

### Technical Details

The native update system works as follows:
1. Hytale server checks for updates based on `updateConfig.checkIntervalSeconds`
2. When update is available, server downloads to `updater/staging/`
3. Server exits with code 8 to signal update ready
4. `start-server.sh` detects exit code 8 and restarts the server
5. Server applies staged update on restart

UpdateConfig options:
- `enabled`: Master toggle for update checking
- `checkIntervalSeconds`: How often to check (3600-86400)
- `notifyPlayersOnAvailable`: Broadcast message when update found
- `patchline`: "release" or "pre-release"
- `runBackupBeforeUpdate`: Create full backup before applying
- `backupConfigBeforeUpdate`: Backup config.json only
- `autoApplyMode`: "DISABLED", "WHEN_EMPTY", "SCHEDULED"
- `autoApplyDelayMinutes`: Delay before auto-apply (1-30)

## [2.0.0] - 2026-01-19 - Security Release (Production Ready)

### Security

This release addresses multiple security vulnerabilities identified during a comprehensive security audit. The panel is now **production-ready** with a security rating of **9/10**.

#### Critical Fixes

- **Command Injection Prevention**: Implemented command whitelist with 35 allowed game commands
  - Commands must start with `/` and match the whitelist
  - Blocked: shell metacharacters (`;`, `|`, `&`), command substitution (`$(`, `` ` ``), variable expansion (`${`), redirection (`>`, `<`)
  - Location: `manager/backend/src/utils/sanitize.ts`

- **Path Traversal Protection**: Added multi-layer validation for all file operations
  - `sanitizeFileName()`: Extracts basename, rejects `..` and hidden files
  - `isPathSafe()`: Validates paths are within allowed directories
  - Applied to: mod/plugin delete, toggle, upload, and config operations
  - Location: `manager/backend/src/utils/pathSecurity.ts`

- **ReDoS (Regular Expression Denial of Service) Protection**: Added regex safety validation
  - Pattern length limit: 100 characters
  - Blocks nested quantifiers: `(a+)+`, `(a*)*`
  - Limits quantifier count (10) and group count (5)
  - Rejects backreferences
  - Location: `manager/backend/src/services/assets.ts`

#### High Priority Fixes

- **Magic Byte File Verification**: Validates uploaded files match expected format
  - ZIP/JAR signature verification: `PK\x03\x04`
  - Binary content detection for text files
  - Dangerous extensions removed: `.dll`, `.so`
  - Location: `manager/backend/src/routes/management.ts`

- **Safe Filename Generation**: Prevents filename collision attacks
  - Uses `crypto.randomBytes(4)` for unique 8-character hex prefix
  - Character whitelist: `[a-zA-Z0-9._-]`
  - Maximum length: 100 characters

- **Non-root Docker Container**: Manager now runs as unprivileged user
  - Created user `manager` (UID/GID 1001)
  - Added `dumb-init` for proper signal handling
  - Location: `manager/Dockerfile`

- **Required Environment Variables**: No more insecure defaults
  - `MANAGER_USERNAME`, `MANAGER_PASSWORD`, `JWT_SECRET` now required
  - Docker Compose uses `${VAR:?error}` syntax to enforce
  - Strict security mode blocks startup with weak credentials
  - Location: `docker-compose.yml`, `manager/backend/src/config.ts`

- **Async bcrypt Operations**: Prevents event loop blocking
  - All `bcrypt.hash()` and `bcrypt.compare()` calls now async
  - Location: `manager/backend/src/services/users.ts`

#### Medium Priority Fixes

- **Global Exception Handler**: Prevents stack trace leakage
  - Express error middleware catches route errors
  - `uncaughtException` and `unhandledRejection` handlers
  - Only exposes error details when `NODE_ENV !== 'production'`
  - Location: `manager/backend/src/index.ts`

- **Content-Security-Policy Header**: Strict CSP via Helmet
  - `frame-ancestors: 'none'` (clickjacking prevention)
  - `object-src: 'none'`
  - `upgrade-insecure-requests`
  - Location: `manager/backend/src/index.ts`

- **CSRF Protection**: Origin/Referer validation
  - Validates request origins against configured CORS origins
  - Blocks state-changing requests from unauthorized origins
  - Logs blocked attempts
  - Location: `manager/backend/src/index.ts`

- **Race Condition Fix**: Debounced player data saves
  - `debouncedSavePlayers()` with 1-second debounce
  - `playersLoadPromise` prevents concurrent loads
  - Location: `manager/backend/src/services/players.ts`

- **JSON Body Limit**: Prevents memory exhaustion attacks
  - `express.json({ limit: '100kb' })`
  - Location: `manager/backend/src/index.ts`

- **Docker Security Options**: Container hardening
  - `security_opt: no-new-privileges:true` on both containers
  - `cap_drop: ALL` on both containers
  - `cap_add: NET_BIND_SERVICE` only on game server
  - Resource limits (CPU, memory)
  - Location: `docker-compose.yml`

#### Low Priority Fixes

- **Password Minimum Length**: Increased from 6 to 8 characters
  - Location: `manager/backend/src/services/users.ts`

- **.dockerignore Files**: Prevents secrets in Docker images
  - Excludes `.env`, `node_modules`, test files, credentials
  - Location: `.dockerignore`, `manager/.dockerignore`

### Security Audit Results

| Category | Rating |
|----------|--------|
| Authentication & Authorization | 9/10 |
| Input Validation | 9/10 |
| Command Injection Prevention | 10/10 |
| Path Traversal Prevention | 9/10 |
| Docker Security | 9/10 |
| Error Handling | 9/10 |
| Cryptography | 10/10 |
| Configuration Security | 9/10 |
| **Overall** | **9/10** |

### Deployment Checklist

Before deploying to production:

- [ ] Set `MANAGER_USERNAME` to a unique admin username
- [ ] Set `MANAGER_PASSWORD` to a strong password (12+ characters recommended)
- [ ] Generate `JWT_SECRET`: `openssl rand -base64 48`
- [ ] Set `CORS_ORIGINS` to your specific domain(s) (not `*`)
- [ ] Configure reverse proxy with TLS (HTTPS)
- [ ] Ensure `SECURITY_MODE=strict` (default)

### Added

- **Permission Health Check**: Automatic detection of file permission issues
  - New `/api/health/permissions` endpoint checks if data directories are writable
  - Frontend banner warns users only when permission issues are detected (silent when OK)
  - Shows affected directories and provides the fix command: `sudo chown -R 1001:1001 /opt/hytale`
  - Helps users upgrading from v1.x to v2.0 fix permission issues from non-root container change
  - Full localization in English, German, and Portuguese

### Known Limitations

- Docker socket exposure is required for container management functionality
- Synchronous backup operations (intentional to prevent concurrent backups)

## [1.7.1] - 2026-01-19

### Added

- **Command Help Page**: Complete in-game /help GUI recreation for the panel
  - 70+ commands organized in 8 categories (Player, Admin, World, Teleport, Entities, Blocks, XP, Debug)
  - Live search functionality to filter commands by name, description, or usage
  - Copy-to-clipboard for quick command usage
  - Permission display for each command
  - Tips for relative coordinates (~) and target selectors (@a, @p, @r, @s)
  - Full localization in English, German, and Portuguese

- **Accept Early Plugins Option**: New toggle in Settings page
  - Enable/disable the `--accept-early-plugins` server flag
  - Allows loading of early-stage plugins before server fully starts
  - Warning about potential instability with early plugins

### Fixed

- **Online Players Display**: Players now show correctly after deleting player/world folders
  - Fixed edge case where deleted player data caused display issues

- **Player Commands via Plugin API**: Commands now work correctly through the API
  - Gamemode changes work properly
  - Kill command functions correctly
  - Respawn command fixed
  - Teleport commands work as expected

- **JVM Memory Display**: No longer shows 0/0 MB
  - Fixed memory stats retrieval from server
  - Proper display of used/total heap memory

- **Performance Monitor Graphs**: Charts now fill available space correctly
  - Fixed layout issues causing graphs to be too small
  - Responsive sizing for different screen sizes

- **Modtale Plugins Installation**: Plugins now install to correct `/mods` directory
  - Fixed path resolution for Modtale downloads

- **Chat Log Localization**: Fully localized in English and German
  - All UI elements properly translated
  - Date/time formatting respects locale

## [1.7.0] - 2026-01-18

### Added

- **Granular Permission System**: Complete role-based access control
  - 53 individual permissions across 18 categories
  - Custom role creation with color badges
  - Permission categories: Dashboard, Server, Console, Performance, Players, Chat, Backups, Scheduler, Worlds, Mods, Plugins, Config, Assets, Users, Roles, Activity, Hytale Auth, Settings
  - Wildcard `*` permission for full admin access
  - System roles (Administrator, Moderator, Operator, Viewer) with predefined permissions

- **i18n for Permission Descriptions**: Internationalized permission management
  - All 53 permissions have translated descriptions in German, English, and Portuguese
  - Nested translation structure for proper vue-i18n compatibility
  - Permission display shows human-readable name with technical key below

- **Styled Permission Checkboxes**: Improved UI for role permission editing
  - Custom styled checkboxes matching app design (orange when checked)
  - Replaced standard HTML checkboxes with accessible peer-checked pattern

- **Enhanced Player Menu**: Complete redesign of the player management interface
  - Click on any player (online or offline) to open detailed player modal
  - Tabbed interface: Overview, Inventory, Appearance, Chat, Deaths
  - Player avatar display in modal header (searched from game assets)
  - Unified player list showing both online and offline players with status indicators

- **Player Inventory Display**: View player inventory from saved JSON files
  - Shows all inventory slots with item icons from extracted game assets
  - Hotbar, main inventory, and tools sections
  - Item tooltips with item names and quantities
  - Item icon caching for fast loading

- **Player Appearance Tab**: View equipped items
  - Head, chest, legs, feet equipment slots
  - Visual display with item icons

- **Death Positions Tab**: Track player death locations
  - List of recent death positions with coordinates
  - World/dimension information
  - Teleport button to send player back to death location
  - Day information showing when death occurred

- **Player Actions**: New actions available via plugin API
  - Heal player to full health
  - Clear player inventory
  - Give items with autocomplete (item names with icons)
  - Teleport to coordinates or death position
  - Kick, ban, whitelist management

- **Item Autocomplete**: Smart item selection for give command
  - Search items by name with live filtering
  - Item icons displayed in dropdown
  - Quantity input field

- **Chat Log System**: Complete overhaul of chat message storage
  - Daily file rotation: Messages stored in `data/chat/global/YYYY-MM-DD.json`
  - Per-player chat logs: `data/chat/players/{name}/YYYY-MM-DD.json`
  - Unlimited message history (no more 1000 message limit)
  - UUID tracking for each chat message (tracks players across name changes)
  - Time range filter in Chat view: 7 days, 14 days, 30 days, or all
  - Shows available days count in the UI

- **Chat Page**: Dedicated page for global chat history
  - Real-time updates via WebSocket
  - Search and filter functionality
  - Player name coloring
  - Pagination for large chat logs

### Fixed

- **User Creation Role Assignment**: Fixed users always being created with "Viewer" role
  - Frontend API was sending `role` instead of `roleId` in request body
  - Backend expected `roleId` parameter, fell back to default 'viewer'
  - Custom role selection now works correctly when creating users

- **Empty Navigation Sections**: Hide sidebar sections when user has no permissions
  - Added `v-if` conditions to Main, Management, and Data sections
  - Sections now hide completely if user has no items with required permissions
  - Admin section already had this behavior

- **Mods & Plugins Page Permission Handling**: Fixed page crash with partial permissions
  - Changed from `Promise.all` to `Promise.allSettled` for loading mods/plugins
  - Checks user permissions before making API calls
  - Users with only `mods.view` can now see mods without `plugins.view`
  - Error only shows if both requests fail (not due to missing permissions)

- **Chat Endpoint Permissions**: Fixed chat requiring `players.view` instead of `chat.view`
  - Changed `/api/players/chat` endpoint from `players.view` to `chat.view`
  - Changed `/api/players/:name/chat` endpoint from `players.view` to `chat.view`
  - Sidebar and backend now use consistent `chat.view` permission

- **Chat Event Detection**: Fixed PlayerChatEvent not being captured
  - Changed from `eventRegistry.register()` to `eventRegistry.registerGlobal()` based on Serilum's Chat-History plugin
  - Chat messages now properly captured and broadcasted via WebSocket

- **Online Player Detection**: Improved accuracy of online status
  - Plugin API used as source of truth for online players
  - Fallback to console commands when plugin unavailable

- **Item Icon Loading**: Fixed various issues with item icon display
  - Better path searching with namespace stripping
  - Fallback search when exact match not found
  - In-memory caching for performance

### Changed

- **Permission Display Order**: Improved readability in role editor
  - Human-readable permission name now displayed prominently on top
  - Technical permission key (e.g., `activity.clear`) shown smaller below
  - Removed monospace font from name, applied to technical key instead

- **KyuubiSoft API Plugin v1.1.6**:
  - Fixed chat event registration using `registerGlobal()` for global chat listener
  - Added UUID to chat message broadcasts
  - Added player action endpoints (heal, clearInventory, giveItem, teleport)
  - Added death position tracking with world coordinates
  - Removed debug logging for cleaner server logs

## [1.5.0] - 2025-01-17

### Added

- **Asset Explorer**: New feature to browse and analyze Hytale game assets
  - Extract and browse the contents of Assets.zip from the server
  - Directory navigation with breadcrumb trail
  - File viewers for different content types:
    - JSON viewer with syntax highlighting
    - Image preview (PNG, JPG, GIF, WebP, BMP, SVG)
    - Text viewer for config files, scripts, UI files, shaders
    - Hex viewer for binary files
  - Advanced search functionality:
    - Plain text search in filenames
    - Glob patterns (`*.json`, `sign*.json`, `data/**/*.png`)
    - Regex support (`/sign\d+\.json/i`)
    - File type filter dropdown (JSON, Images, UI, Shaders, etc.)
    - Content search within text files
  - Async extraction with live progress display (file count, current file)
  - Handles large archives (3GB+) without timeout or memory issues
  - Persistent cache via Docker volume (survives container rebuilds)
  - Assets are excluded from backups (server-provided data)
  - Automatic update detection when Assets.zip changes

- **Reverse Proxy Support**: Added `TRUST_PROXY` environment variable for domain routing behind reverse proxies
  - Enables proper handling of `X-Forwarded-*` headers when running behind nginx, traefik, caddy, etc.
  - Required for HTTPS access via custom domains (e.g., `manager.example.com`)
  - Set `TRUST_PROXY=true` in `.env` when using a reverse proxy

- **Patchline Toggle**: Added UI toggle in Settings to switch between "release" and "pre-release" patchlines without editing the .env file
  - Panel stores patchline preference in `/opt/hytale/data/panel-config.json`
  - When patchline changes, server files (HytaleServer.jar, Assets.zip, .hytale-version) are automatically deleted to trigger redownload on next container restart
  - Shows restart banner when patchline is changed

- **Dashboard Patchline Badge**: Added colored badge in Dashboard Server Info card showing current patchline
  - Green badge for "release"
  - Orange badge for "pre-release"
  - Falls back to panel setting when server info unavailable

- **Mod Store Localization**: Added multi-language support for mod descriptions and hints
  - Mod entries now support localized descriptions (DE, EN, PT-BR)
  - Added hints field for additional mod-specific information (e.g., port configuration notes)
  - EasyWebMap includes hint about configuring WEBMAP_PORT in .env

- **Translations**: Added German, English, and Brazilian Portuguese translations for:
  - Patchline settings and labels
  - Restart notifications
  - Mod store hints
  - Console reconnect and load all buttons

- **Console Reconnect Button**: Added manual reconnect button that appears when WebSocket connection is lost
  - Allows users to manually reconnect without refreshing the page

- **Console Load All Logs**: Added button to load all available logs from the server
  - Backend limit increased from 1,000 to 10,000 logs
  - `tail=0` parameter loads all available logs

- **Enhanced Update Check**: Update check now shows both release and pre-release versions
  - Backend checks both patchlines in parallel for faster results
  - Dashboard displays version cards for both release and pre-release
  - Active patchline is highlighted with colored border
  - "Update available!" indicator shown for each patchline with updates

### Fixed

- **Manager Container Healthcheck**: Fixed container showing "unhealthy" status
  - Increased healthcheck start-period from 5s to 30s
  - Added wget to alpine image for healthcheck command
  - Healthcheck now properly waits for application startup

- **Update Check Patchline**: Fixed hardcoded 'release' patchline in update check endpoint to use configured patchline setting

- **Console Log Stream**: Fixed log streaming issues where updates would stop arriving
  - Backend now automatically restarts log stream after 3 seconds when it ends or errors
  - Added Docker multiplexed stream demultiplexing to properly parse 8-byte header frames
  - WebSocket reconnection now uses exponential backoff (3s, 6s, 12s, 24s, 48s)
  - Added automatic retry after 30 seconds even when max reconnect attempts reached

- **Console Auto-Scroll**: Fixed auto-scroll not always scrolling to bottom
  - Added 100ms polling interval to continuously check if scroll is needed
  - Scroll function now retries multiple times to ensure DOM is fully rendered
  - Uses `flush: 'post'` and `requestAnimationFrame` for reliable timing

- **Console Store Reactivity**: Fixed logs not always updating in the UI
  - Changed from `slice()` to `splice()` for in-place array modification
  - Added update counter (`logsUpdated`) for guaranteed reactivity

- **Dashboard Patchline Display**: Fixed dashboard showing wrong patchline after switching
  - Now prioritizes panel setting (user's configuration) over plugin value
  - Plugin value is only used as fallback when panel setting unavailable

- **Backup Download**: Fixed "Missing or invalid authorization header" error when downloading backups
  - Changed from direct URL open to blob download via axios with auth header
  - Creates temporary download link for the file blob

- **Backup Size Display**: Fixed Hytale server backups showing as 0 MB
  - Added support for additional backup formats (.bak, .backup, backup_*, hytale_*)
  - Small files now show at least 0.01 MB instead of rounding to 0
  - Hytale server backups (backup_*) are now correctly detected as "auto" type
  - Added error handling for files with permission issues
