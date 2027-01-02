import {
  datetime,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const id = (name = "id") => varchar(name, { length: 36 });
const moment = (name: string) => datetime(name, { mode: "date", fsp: 3 });

export const courses = mysqlTable(
  "courses",
  {
    id: id().primaryKey(),
    slug: varchar("slug", { length: 191 }).notNull(),
    title: varchar("title", { length: 191 }).notNull(),
    summary: varchar("summary", { length: 300 }).notNull(),
    description: text("description").notNull(),
    topic: varchar("topic", { length: 191 }).notNull(),
    level: varchar("level", { length: 64 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    createdAt: moment("created_at").notNull(),
    updatedAt: moment("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("courses_slug_idx").on(table.slug),
    index("courses_status_idx").on(table.status),
  ],
);

export const courseModules = mysqlTable(
  "course_modules",
  {
    id: id().primaryKey(),
    courseId: id("course_id").notNull(),
    title: varchar("title", { length: 191 }).notNull(),
    position: int("position").notNull(),
  },
  (table) => [uniqueIndex("course_modules_position_idx").on(table.courseId, table.position)],
);

export const courseLessons = mysqlTable(
  "course_lessons",
  {
    id: id().primaryKey(),
    moduleId: id("module_id").notNull(),
    title: varchar("title", { length: 191 }).notNull(),
    content: text("content").notNull(),
    position: int("position").notNull(),
    videoService: varchar("video_service", { length: 32 }),
    videoId: varchar("video_id", { length: 191 }),
  },
  (table) => [uniqueIndex("course_lessons_position_idx").on(table.moduleId, table.position)],
);

export const courseEnrollments = mysqlTable(
  "course_enrollments",
  {
    id: id().primaryKey(),
    studentId: id("student_id").notNull(),
    courseId: id("course_id").notNull(),
    joinedAt: moment("joined_at").notNull(),
  },
  (table) => [
    uniqueIndex("course_enrollments_student_course_idx").on(table.studentId, table.courseId),
    index("course_enrollments_course_idx").on(table.courseId),
  ],
);

export const courseLessonProgress = mysqlTable(
  "course_lesson_progress",
  {
    id: id().primaryKey(),
    enrollmentId: id("enrollment_id").notNull(),
    lessonId: id("lesson_id").notNull(),
    completedAt: moment("completed_at").notNull(),
  },
  (table) => [
    uniqueIndex("course_lesson_progress_enrollment_lesson_idx").on(
      table.enrollmentId,
      table.lessonId,
    ),
  ],
);
