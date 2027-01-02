import { PLATFORM_SCHEMA_STATEMENTS } from "./platform-schema-sql.ts";
import { SCHEMA_STATEMENTS } from "./schema-sql.ts";
import {
  COURSE_SCHEMA_STATEMENTS,
  COURSE_PROGRESS_SCHEMA_STATEMENTS,
} from "./courses/schema-sql.ts";

// `scripts/db-migrate.mjs` loads this file with plain Node, so imports here and in the files it
// reaches are relative and carry their extension.

export interface Migration {
  id: string;
  statements: readonly string[];
}

/** Applied in order, once each. Statements must be safe to repeat after a run that stopped halfway. */
export const MIGRATIONS: readonly Migration[] = [
  { id: "0001_admin_and_question_bank", statements: SCHEMA_STATEMENTS },
  { id: "0002_competition_platform", statements: PLATFORM_SCHEMA_STATEMENTS },
  { id: "0003_courses", statements: COURSE_SCHEMA_STATEMENTS },
  {
    id: "0004_course_progress",
    statements: COURSE_PROGRESS_SCHEMA_STATEMENTS,
  },
];

interface QueryClient {
  query: (sql: string, values?: unknown[]) => Promise<[unknown, unknown]>;
}

function appliedIds(rows: unknown) {
  if (!Array.isArray(rows)) return new Set<string>();
  return new Set(
    rows.flatMap((row: unknown) =>
      typeof row === "object" && row !== null && "id" in row && typeof row.id === "string"
        ? [row.id]
        : [],
    ),
  );
}

/** Brings the database up to date and returns the ids it applied. */
export async function runMigrations(client: QueryClient) {
  await client.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      id VARCHAR(191) PRIMARY KEY NOT NULL,
      applied_at VARCHAR(40) NOT NULL
    )`,
  );
  const [rows] = await client.query("SELECT id FROM schema_migrations");
  const done = appliedIds(rows);
  const applied: string[] = [];
  for (const migration of MIGRATIONS) {
    if (done.has(migration.id)) continue;
    for (const statement of migration.statements) {
      await client.query(statement);
    }
    // IGNORE: two servers starting together may both get here.
    await client.query("INSERT IGNORE INTO schema_migrations (id, applied_at) VALUES (?, ?)", [
      migration.id,
      new Date().toISOString(),
    ]);
    applied.push(migration.id);
  }
  return applied;
}
