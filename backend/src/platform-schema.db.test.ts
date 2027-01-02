import { getTableConfig, MySqlTable } from "drizzle-orm/mysql-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MIGRATIONS, runMigrations } from "@/server/migrations";
import * as platformSchema from "@/server/platform-schema";
import * as adminSchema from "@/server/schema";
import { openTestDatabase } from "@/server/test/database";

import * as courseSchema from "@/server/courses/schema";

import { vi } from "vitest";
import { addUser } from "@/server/test/database";
import { addDraft, addVerifiedOrganisation, publish, times } from "@/server/test/scenario";
import { getMyCompetition } from "@/server/platform/competitions";

let test: Awaited<ReturnType<typeof openTestDatabase>>;
beforeAll(async () => {
  test = await openTestDatabase();
});
afterAll(() => test.close());

describe("migrations", () => {
  it("build an empty database, and change nothing the second time", async () => {
    expect(test.applied).toEqual(MIGRATIONS.map((migration) => migration.id));
    expect(await runMigrations(test.pool)).toEqual([]);
  });

  it("can be repeated after a run that stopped before it was recorded", async () => {
    await test.pool.query("DELETE FROM schema_migrations");
    expect(await runMigrations(test.pool)).toHaveLength(MIGRATIONS.length);
  });

  it("create every column the code reads, with the same rules about empty values", async () => {
    const [rows] = await test.pool.query<import("mysql2").RowDataPacket[]>(
      "SELECT table_name AS t, column_name AS c, is_nullable AS n FROM information_schema.columns WHERE table_schema = DATABASE()",
    );
    const real = new Set(
      rows.map(
        (row) =>
          `${String(row["t"])}.${String(row["c"])} ${row["n"] === "YES" ? "null" : "not null"}`,
      ),
    );
    const tables = Object.values({
      ...adminSchema,
      ...platformSchema,
      ...courseSchema,
    }).filter((value) => value instanceof MySqlTable);
    expect(tables.length).toBeGreaterThan(25);
    const missing = tables.flatMap((table) => {
      const config = getTableConfig(table);
      return config.columns
        .map(
          (column) =>
            `${config.name}.${column.name} ${column.notNull || column.primary ? "not null" : "null"}`,
        )
        .filter((entry) => !real.has(entry));
    });
    expect(missing).toEqual([]);
  });
});

describe("Course migration compatibility", () => {
  it("preserves existing competitions during the course migration", async () => {
    const legacy = await openTestDatabase();

    try {
      // Recreate the old schema in this isolated test database.

      // Recreate the old schema in this isolated test database.
      await legacy.pool.query("DROP TABLE course_lesson_progress");
      await legacy.pool.query("DROP TABLE course_enrollments");
      await legacy.pool.query("DROP TABLE course_lessons");
      await legacy.pool.query("DROP TABLE course_modules");
      await legacy.pool.query("DROP TABLE courses");

      await legacy.pool.query("DELETE FROM schema_migrations WHERE id IN (?, ?)", [
        "0003_courses",
        "0004_course_progress",
      ]);

      vi.useFakeTimers({
        toFake: ["Date"],
        now: new Date(times.beforeOpen),
      });

      const owner = await addUser(legacy.db, "Legacy Owner");

      const organisationId = await addVerifiedOrganisation(legacy.db, owner);

      const competitionId = await addDraft(legacy.db, owner, organisationId);

      const before = await publish(legacy.db, owner, competitionId);

      expect(await runMigrations(legacy.pool)).toEqual(["0003_courses", "0004_course_progress"]);

      const after = await getMyCompetition(legacy.db, owner, competitionId);

      expect(after).toEqual(before);

      expect(await legacy.db.select().from(courseSchema.courses)).toEqual([]);

      expect(await runMigrations(legacy.pool)).toEqual([]);
    } finally {
      vi.useRealTimers();
      await legacy.close();
    }
  });
});
