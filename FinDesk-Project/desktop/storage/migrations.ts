import { DatabaseSync } from 'node:sqlite';
import { initialCategories, parseCategoryState } from '../../application/categories';
import { initialCategoryRules } from '../../application/category-rules';
import { createDemoScenario } from '../../fixtures/financas/demo';
import { initialSubscriptions } from '../../fixtures/financas/subscriptions';
import { parseSubscriptionCatalogue } from '../../application/subscriptions';
import { initialMerchants } from '../../application/expenses';
import { parseCommitmentPayment } from '../../application/commitment-payment';
import {
  parseStoredJson,
  StorageFailure,
  upgradePreferencesV1,
  upgradePreferencesV2,
  validateSnapshot,
} from './contracts';

export interface Migration {
  readonly version: number;
  readonly sql: string;
  readonly apply?: (database: DatabaseSync) => void;
}
export const DEMO_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
  CREATE TABLE storage_identity (kind TEXT NOT NULL CHECK (kind = 'demo'), initialized INTEGER NOT NULL DEFAULT 0 CHECK (initialized IN (0, 1))) STRICT;
  INSERT INTO storage_identity (kind) VALUES ('demo');
  CREATE TABLE demo_state (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    payload TEXT NOT NULL CHECK (json_valid(payload))
  ) STRICT;
`,
  },
  {
    version: 2,
    sql: `CREATE TABLE category_state (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      payload TEXT NOT NULL CHECK (json_valid(payload))
    ) STRICT;`,
    apply(database) {
      database
        .prepare('INSERT INTO category_state VALUES (1, ?)')
        .run(JSON.stringify(initialCategories()));
    },
  },
  {
    version: 3,
    sql: `CREATE TABLE category_rules (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      payload TEXT NOT NULL CHECK (json_valid(payload))
    ) STRICT;`,
    apply(database) {
      const row = database.prepare('SELECT payload FROM demo_state WHERE singleton = 1').get();
      const categories = database
        .prepare('SELECT payload FROM category_state WHERE singleton = 1')
        .get();
      if (!categories) throw new StorageFailure('corrupt');
      parseCategoryState(parseStoredJson(categories['payload']));
      const movements = row
        ? validateSnapshot(parseStoredJson(row['payload'])).facts.movements
        : createDemoScenario().facts.movements;
      database
        .prepare('INSERT INTO category_rules VALUES (1, ?)')
        .run(JSON.stringify(initialCategoryRules(movements)));
    },
  },
  {
    version: 4,
    sql: `CREATE TABLE merchant_state (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;
      CREATE TABLE expense_requests (request_id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload)), movement_id TEXT NOT NULL UNIQUE) STRICT;`,
    apply(database) {
      const row = database.prepare('SELECT payload FROM demo_state WHERE singleton = 1').get();
      const scenario = createDemoScenario();
      const snapshot = row
        ? validateSnapshot(parseStoredJson(row['payload']))
        : {
            formatVersion: 1 as const,
            seedId: 'demo-financas-v1' as const,
            seedVersion: 1 as const,
            asOf: scenario.clock.today(),
            timezone: scenario.timezone,
            facts: scenario.facts,
          };
      database
        .prepare('INSERT INTO merchant_state VALUES (1, ?)')
        .run(JSON.stringify(initialMerchants(snapshot)));
    },
  },
  {
    version: 5,
    sql: `CREATE TABLE expense_edits (request_id TEXT PRIMARY KEY, movement_id TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload)), revision INTEGER NOT NULL CHECK (revision > 0), UNIQUE(movement_id, revision)) STRICT;`,
  },
  {
    version: 6,
    sql: `CREATE TABLE expense_trash (movement_id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload)), position INTEGER NOT NULL CHECK (position >= 0), revision INTEGER NOT NULL CHECK (revision > 0), deleted INTEGER NOT NULL CHECK (deleted IN (0, 1))) STRICT;
      CREATE TABLE expense_lifecycle_requests (request_id TEXT PRIMARY KEY, operation TEXT NOT NULL CHECK (operation IN ('delete', 'recover')), movement_id TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;`,
  },
  {
    version: 7,
    sql: `CREATE TABLE commitment_requests (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;
      CREATE TABLE commitment_edits (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload)), revision INTEGER NOT NULL CHECK (revision > 0), UNIQUE(commitment_id, revision)) STRICT;`,
  },
  {
    version: 8,
    sql: `CREATE TABLE commitment_payments (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL UNIQUE, movement_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;`,
  },
  {
    version: 9,
    sql: `ALTER TABLE commitment_payments RENAME TO commitment_payments_v8;
      CREATE TABLE commitment_payments (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL, movement_id TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;
      INSERT INTO commitment_payments SELECT * FROM commitment_payments_v8;
      DROP TABLE commitment_payments_v8;
      CREATE INDEX commitment_payments_commitment ON commitment_payments(commitment_id);
      CREATE INDEX commitment_payments_movement ON commitment_payments(movement_id);
      CREATE TABLE commitment_payment_changes (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL, previous_movement_id TEXT NOT NULL, next_movement_id TEXT, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;
      CREATE INDEX commitment_payment_changes_commitment ON commitment_payment_changes(commitment_id);
      CREATE INDEX commitment_payment_changes_previous ON commitment_payment_changes(previous_movement_id);
      CREATE INDEX commitment_payment_changes_next ON commitment_payment_changes(next_movement_id);`,
    apply(database) {
      for (const row of database.prepare('SELECT * FROM commitment_payments').all()) {
        try {
          const input = parseCommitmentPayment(parseStoredJson(row['payload']));
          if (
            input.requestId !== row['request_id'] ||
            input.commitmentId !== row['commitment_id'] ||
            typeof row['movement_id'] !== 'string' ||
            !row['movement_id'].trim() ||
            row['movement_id'].length > 160 ||
            (input.payment.mode === 'existing' && input.payment.movementId !== row['movement_id'])
          )
            throw new Error();
        } catch {
          throw new StorageFailure('corrupt');
        }
      }
    },
  },
  {
    version: 10,
    sql: `CREATE TABLE commitment_series_requests (request_id TEXT PRIMARY KEY, series_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;`,
  },
  {
    version: 11,
    sql: `CREATE TABLE commitment_series_changes (request_id TEXT PRIMARY KEY, series_id TEXT NOT NULL, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;`,
  },
  {
    version: 12,
    sql: `CREATE TABLE subscription_catalogue (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;`,
    apply(database) {
      const row = database.prepare('SELECT payload FROM demo_state WHERE singleton = 1').get();
      const scenario = createDemoScenario();
      const snapshot = row
        ? validateSnapshot(parseStoredJson(row['payload']))
        : {
            formatVersion: 1 as const,
            seedVersion: 1 as const,
            seedId: 'demo-financas-v1' as const,
            asOf: scenario.clock.today(),
            timezone: scenario.timezone,
            facts: scenario.facts,
          };
      const catalogue = parseSubscriptionCatalogue(initialSubscriptions(snapshot), snapshot);
      database
        .prepare('INSERT INTO subscription_catalogue VALUES (1, ?)')
        .run(JSON.stringify(catalogue));
    },
  },
  {
    version: 13,
    sql: `CREATE TABLE subscription_requests (request_id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL UNIQUE, payload_hash TEXT NOT NULL) STRICT;
      CREATE TABLE subscription_images (subscription_id TEXT PRIMARY KEY, png BLOB NOT NULL CHECK (length(png) <= 1200000)) STRICT;`,
  },
  {
    version: 14,
    sql: `CREATE TABLE subscription_edits (
      request_id TEXT PRIMARY KEY, subscription_id TEXT NOT NULL, payload_hash TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK (revision > 0), UNIQUE(subscription_id, revision)
    ) STRICT;`,
  },
];
export const PREFERENCE_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
  CREATE TABLE storage_identity (kind TEXT NOT NULL CHECK (kind = 'preferences'), initialized INTEGER NOT NULL DEFAULT 0 CHECK (initialized IN (0, 1))) STRICT;
  INSERT INTO storage_identity (kind) VALUES ('preferences');
  CREATE TABLE preferences (
    key TEXT PRIMARY KEY,
    payload TEXT NOT NULL CHECK (json_valid(payload))
  ) STRICT;
`,
  },
  {
    version: 2,
    sql: '',
    apply(database) {
      const initialized = database.prepare('SELECT initialized FROM storage_identity').get()?.[
        'initialized'
      ];
      const row = database
        .prepare("SELECT payload FROM preferences WHERE key = 'finance.v1'")
        .get();
      if (initialized === 0 && !row) return;
      if (initialized !== 1 || !row) throw new StorageFailure('corrupt');
      let upgraded;
      try {
        upgraded = upgradePreferencesV1(parseStoredJson(row['payload']));
      } catch {
        throw new StorageFailure('corrupt');
      }
      database
        .prepare('UPDATE preferences SET key = ?, payload = ? WHERE key = ?')
        .run('finance.v2', JSON.stringify(upgraded), 'finance.v1');
    },
  },
  {
    version: 3,
    sql: '',
    apply(database) {
      const initialized = database.prepare('SELECT initialized FROM storage_identity').get()?.[
        'initialized'
      ];
      const row = database
        .prepare("SELECT payload FROM preferences WHERE key = 'finance.v2'")
        .get();
      if (initialized === 0 && !row) return;
      if (initialized !== 1 || !row) throw new StorageFailure('corrupt');
      try {
        const upgraded = upgradePreferencesV2(parseStoredJson(row['payload']));
        database
          .prepare('UPDATE preferences SET key = ?, payload = ? WHERE key = ?')
          .run('finance.v3', JSON.stringify(upgraded), 'finance.v2');
      } catch {
        throw new StorageFailure('corrupt');
      }
    },
  },
];

/** Uma transação para todas as migrações pendentes. Não há recuperação destrutiva. */
export function migrate(
  database: DatabaseSync,
  kind: 'demo' | 'preferences',
  migrations: readonly Migration[],
): void {
  if (!migrations.length || migrations.some((migration, index) => migration.version !== index + 1))
    throw new StorageFailure('incompatible');
  database.exec('BEGIN IMMEDIATE');
  try {
    const version = database.prepare('PRAGMA user_version').get()?.['user_version'];
    if (
      !Number.isSafeInteger(version) ||
      (version as number) < 0 ||
      (version as number) > migrations.length
    )
      throw new StorageFailure('incompatible');
    if (version === 0) {
      const tables = database
        .prepare("SELECT name FROM sqlite_master WHERE substr(name, 1, 7) != 'sqlite_'")
        .all();
      if (tables.length) throw new StorageFailure('incompatible');
    } else {
      const rows = database.prepare('SELECT kind FROM storage_identity').all();
      if (rows.length !== 1 || rows[0]?.['kind'] !== kind) throw new StorageFailure('incompatible');
    }
    for (const migration of migrations) {
      if (migration.version > (version as number)) {
        if (!Number.isSafeInteger(migration.version) || migration.version < 1)
          throw new StorageFailure('incompatible');
        database.exec(migration.sql);
        migration.apply?.(database);
        database.exec(`PRAGMA user_version = ${migration.version}`);
      }
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
