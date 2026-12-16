/**
 * Schema for the Hytale 0.7/0.8 server's config.json.
 *
 * Only what keeps the server from starting is an error: a known field with
 * the wrong type, an enum value the server does not know, a count below the
 * server's own minimum. The server reads the file with strict codecs and
 * refuses to start ("Failed to read server config!") on any of these.
 * Everything else is passed through untouched: the file carries module, mod
 * and storage settings the panel does not model, and new server versions add
 * fields. Keys the server does not know at all are ignored by it and dropped
 * the next time it saves its config.
 */
import { z } from 'zod';
import { isJsonObject } from '../utils/losslessJson.js';

/** Game modes of Hytale 0.7; `Defaults.GameMode` matches them case-insensitively. */
export const SERVER_GAME_MODES = ['Adventure', 'Creative'] as const;
export type ServerGameMode = (typeof SERVER_GAME_MODES)[number];
export const HARDCORE_MODES = ['None', 'PerPlayer', 'Global'] as const;
/** The server clamps MaxViewRadius to 1..32 (and warns) when it loads the file. */
export const MIN_VIEW_RADIUS = 1;
export const MAX_VIEW_RADIUS = 32;
/** Spelling of the update modes in config.json (see services/updateSettings.ts). */
const AUTO_APPLY_MODES = ['Disabled', 'WhenEmpty', 'Scheduled'] as const;

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;
const int32 = () => z.number().int().min(INT32_MIN).max(INT32_MAX);
const anyObject = () => z.object({}).passthrough();

function caseInsensitive<T extends readonly string[]>(values: T) {
  return z.string().refine((v) => values.some((m) => m.toLowerCase() === v.toLowerCase()), {
    message: `must be one of ${values.join(', ')}`,
  });
}

/** The canonical spelling of a game mode, or null when the server would refuse it. */
export function normalizeGameMode(value: unknown): ServerGameMode | null {
  if (typeof value !== 'string') return null;
  return SERVER_GAME_MODES.find((m) => m.toLowerCase() === value.toLowerCase()) ?? null;
}

const DefaultsSchema = z
  .object({
    World: z.string().optional(),
    GameMode: caseInsensitive(SERVER_GAME_MODES).optional(),
    GameModeTypeOnDeath: z.string().optional(),
    HardcoreMode: caseInsensitive(HARDCORE_MODES).optional(),
    HardcoreLives: int32().min(1).optional(),
    CrashRecovery: anyObject().optional(),
  })
  .passthrough();

const UpdateSchema = z
  .object({
    Enabled: z.boolean().optional(),
    CheckIntervalSeconds: int32().optional(),
    NotifyPlayersOnAvailable: z.boolean().optional(),
    Patchline: z.string().optional(),
    RunBackupBeforeUpdate: z.boolean().optional(),
    BackupConfigBeforeUpdate: z.boolean().optional(),
    AutoApplyMode: z.enum(AUTO_APPLY_MODES).optional(),
    AutoApplyDelayMinutes: int32().optional(),
  })
  .passthrough();

const BackupSchema = z
  .object({
    Enabled: z.boolean().optional(),
    FrequencyMinutes: int32().min(1).optional(),
    Directory: z.string().min(1).optional(),
    MaxCount: int32().min(1).optional(),
    ArchiveMaxCount: int32().min(1).optional(),
  })
  .passthrough();

// New in 0.8.0. Values out of range are not fatal: the server logs a warning
// and uses its default (see configWarnings).
const SchedulerSchema = z
  .object({
    MaxThreads: int32().optional(),
  })
  .passthrough();

export const WORK_POOL_BANDS = ['Urgent', 'High', 'Normal', 'Low'] as const;

const WorkPoolSchema = z
  .object({
    MaxThreads: int32().optional(),
    BandShares: z.record(z.string(), z.number()).optional(),
    BucketWeights: z.record(z.string(), z.number()).optional(),
  })
  .passthrough();

/** Scheduler.MaxThreads: 1..256, read at start. */
export const SCHEDULER_MAX_THREADS = 256;
/** HytaleGenerator settings removed in 0.8.0 (use WorkPool or ConcurrencyOverride). */
const REMOVED_GENERATOR_KEYS = [
  'LowPriorityConcurrency',
  'NormalPriorityConcurrency',
  'HighPriorityConcurrency',
] as const;

export const HytaleConfigSchema = z
  .object({
    Version: int32().optional(),
    ServerName: z.string().optional(),
    MOTD: z.string().optional(),
    Password: z.string().optional(),
    MaxPlayers: int32().optional(),
    MaxViewRadius: int32().optional(),
    Defaults: DefaultsSchema.optional(),
    ConnectionTimeouts: anyObject().optional(),
    RateLimit: anyObject().optional(),
    Modules: anyObject().optional(),
    LogLevels: anyObject().optional(),
    Mods: anyObject().optional(),
    ModLoadOrder: z.array(z.string()).optional(),
    DefaultModsEnabled: z.boolean().optional(),
    RequireJoinPermission: z.boolean().optional(),
    DisplayTmpTagsInStrings: z.boolean().optional(),
    PlayerStorage: anyObject().optional(),
    UniverseResourceStorage: anyObject().optional(),
    BanStorage: anyObject().optional(),
    AuthCredentialStore: anyObject().optional(),
    Update: UpdateSchema.optional(),
    Backup: BackupSchema.optional(),
    WorldMap: anyObject().optional(),
    Scheduler: SchedulerSchema.optional(),
    WorkPool: WorkPoolSchema.optional(),
    // Error reporting target: missing = the game's default, "" = off.
    SentryDsn: z.string().optional(),
    FallbackServer: z
      .object({
        Host: z.string(),
        // Read as a signed 16-bit value.
        Port: z.number().int().min(-32768).max(32767),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type HytaleConfig = z.infer<typeof HytaleConfigSchema>;

/**
 * Keys earlier panel versions wrote that Hytale never read. `updateConfig`
 * is handled with the update settings (services/updateSettings.ts).
 */
export const LEGACY_SERVER_KEYS = ['Whitelist', 'AllowOp', 'ViewRadius'] as const;

export interface HytaleConfigParseResult {
  ok: boolean;
  config: HytaleConfig | Record<string, unknown>;
  /** Problems that keep the server from starting. */
  issues: string[];
  /** Accepted, but the server changes or ignores the value. */
  warnings: string[];
}

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`);
}

function configWarnings(raw: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  const radius = raw.MaxViewRadius;
  if (
    Number.isInteger(radius) &&
    ((radius as number) < MIN_VIEW_RADIUS || (radius as number) > MAX_VIEW_RADIUS)
  ) {
    warnings.push(
      `MaxViewRadius: the server uses ${Math.min(Math.max(radius as number, MIN_VIEW_RADIUS), MAX_VIEW_RADIUS)} (allowed ${MIN_VIEW_RADIUS}-${MAX_VIEW_RADIUS})`,
    );
  }
  for (const key of LEGACY_SERVER_KEYS) {
    if (key in raw) warnings.push(`${key}: not a server setting; the server ignores it`);
  }
  warnings.push(...workerWarnings(raw));
  for (const path of findKeys(raw, REMOVED_GENERATOR_KEYS)) {
    warnings.push(
      `${path}: removed in Hytale 0.8.0 and ignored; use WorkPool or ConcurrencyOverride instead`,
    );
  }
  return warnings;
}

function outOfRange(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && (value < min || value > max);
}

/** Values the 0.8.0 server replaces with its default (it logs the same warning). */
function workerWarnings(raw: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  const scheduler = raw.Scheduler;
  if (isJsonObject(scheduler) && outOfRange(scheduler.MaxThreads, 1, SCHEDULER_MAX_THREADS)) {
    warnings.push(
      `Scheduler.MaxThreads: must be 1-${SCHEDULER_MAX_THREADS}; the server uses its default`,
    );
  }
  const pool = raw.WorkPool;
  if (!isJsonObject(pool)) return warnings;
  if (outOfRange(pool.MaxThreads, 1, INT32_MAX)) {
    warnings.push('WorkPool.MaxThreads: must be at least 1; the server uses its default');
  }
  if (isJsonObject(pool.BandShares)) {
    for (const [band, share] of Object.entries(pool.BandShares)) {
      if (!WORK_POOL_BANDS.includes(band as (typeof WORK_POOL_BANDS)[number])) {
        warnings.push(`WorkPool.BandShares.${band}: not a band (${WORK_POOL_BANDS.join(', ')})`);
      } else if (outOfRange(share, 0.01, 1)) {
        warnings.push(`WorkPool.BandShares.${band}: must be 0.01-1; the server uses its default`);
      }
    }
  }
  if (isJsonObject(pool.BucketWeights)) {
    for (const [bucket, weight] of Object.entries(pool.BucketWeights)) {
      if (outOfRange(weight, 0.01, 100)) {
        warnings.push(
          `WorkPool.BucketWeights.${bucket}: must be 0.01-100; the server uses its default`,
        );
      }
    }
  }
  return warnings;
}

/** Dotted paths of every occurrence of `keys` in a JSON value (bounded depth). */
function findKeys(value: unknown, keys: readonly string[], prefix = '', depth = 0): string[] {
  if (depth > 8 || !isJsonObject(value)) return [];
  const found: string[] = [];
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (keys.includes(key)) found.push(path);
    found.push(...findKeys(child, keys, path, depth + 1));
  }
  return found;
}

export function parseHytaleConfig(raw: unknown): HytaleConfigParseResult {
  if (!isJsonObject(raw)) {
    return { ok: false, config: {}, issues: ['<root>: must be a JSON object'], warnings: [] };
  }
  const result = HytaleConfigSchema.safeParse(raw);
  const warnings = configWarnings(raw);
  if (result.success) return { ok: true, config: result.data, issues: [], warnings };
  return { ok: false, config: raw, issues: formatIssues(result.error), warnings };
}

export interface LegacyChange {
  /** Dotted path of the key in the file. */
  key: string;
  action: 'removed' | 'renamed' | 'repaired';
  /** The value found (never the password). */
  value: unknown;
  /** Target key for a rename, new value for a repair. */
  to?: string;
  /** Why, for the log and the panel notice. */
  note: string;
}

/**
 * Cleans up what earlier panel versions wrote into config.json:
 *  - `Whitelist` and `AllowOp` were never server settings and are removed. A
 *    `Whitelist: true` is NOT turned into `RequireJoinPermission`: the server
 *    never enforced it, and switching it on now would lock out every player
 *    without the join permission.
 *  - `ViewRadius` becomes `MaxViewRadius` when that is not set yet.
 *  - a `Defaults.GameMode` the server cannot read (the wizard offered
 *    Survival and Spectator) keeps it from starting; it becomes Adventure.
 * Pure and idempotent: null when there is nothing to do.
 */
export function migrateLegacyServerConfig(
  raw: unknown,
): { config: Record<string, unknown>; changes: LegacyChange[] } | null {
  if (!isJsonObject(raw)) return null;
  const next: Record<string, unknown> = { ...raw };
  const changes: LegacyChange[] = [];

  if ('Whitelist' in next) {
    const value = next.Whitelist;
    delete next.Whitelist;
    changes.push({
      key: 'Whitelist',
      action: 'removed',
      value,
      note:
        value === true
          ? 'The setup wizard stored "whitelist on" under a key Hytale never read: the whitelist was never active. Turn it on in the whitelist page if you want it.'
          : 'Not a Hytale setting.',
    });
  }
  if ('AllowOp' in next) {
    changes.push({
      key: 'AllowOp',
      action: 'removed',
      value: next.AllowOp,
      note: 'Not a Hytale setting; the OP switch is a start option of the panel.',
    });
    delete next.AllowOp;
  }
  if ('ViewRadius' in next) {
    const value = next.ViewRadius;
    delete next.ViewRadius;
    const usable =
      Number.isInteger(value) &&
      (value as number) >= MIN_VIEW_RADIUS &&
      (value as number) <= MAX_VIEW_RADIUS;
    if (usable && next.MaxViewRadius === undefined) {
      next.MaxViewRadius = value;
      changes.push({
        key: 'ViewRadius',
        action: 'renamed',
        value,
        to: 'MaxViewRadius',
        note: 'Hytale reads the view radius from MaxViewRadius.',
      });
    } else {
      changes.push({
        key: 'ViewRadius',
        action: 'removed',
        value,
        note: usable
          ? 'Hytale reads MaxViewRadius, which is already set.'
          : 'Not a usable view radius.',
      });
    }
  }
  if (isJsonObject(next.Defaults) && next.Defaults.GameMode !== undefined) {
    const mode = next.Defaults.GameMode;
    if (normalizeGameMode(mode) === null) {
      next.Defaults = { ...next.Defaults, GameMode: 'Adventure' };
      changes.push({
        key: 'Defaults.GameMode',
        action: 'repaired',
        value: mode,
        to: 'Adventure',
        note: 'Hytale only knows Adventure and Creative; the server could not start with this value.',
      });
    }
  }
  return changes.length > 0 ? { config: next, changes } : null;
}
