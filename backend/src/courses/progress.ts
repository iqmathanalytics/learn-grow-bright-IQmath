import { and, asc, eq, inArray } from "drizzle-orm";

import { inTransaction, type Database, type Db } from "@/server/db";
import {
  courses,
  courseEnrollments,
  courseModules,
  courseLessons,
  courseLessonProgress,
} from "@/server/courses/schema";
import { PlatformError } from "@/server/platform/errors";
import type { Viewer } from "@/server/platform/viewer";

async function requireEnrollment(db: Db, viewer: Viewer, courseId: string) {
  const [enrollment] = await db
    .select()
    .from(courseEnrollments)
    .where(
      and(eq(courseEnrollments.studentId, viewer.id), eq(courseEnrollments.courseId, courseId)),
    )
    .limit(1);

  if (!enrollment) {
    throw new PlatformError("forbidden", "Join this course to continue.");
  }

  return enrollment;
}

export async function joinCourse(db: Database, viewer: Viewer, courseId: string) {
  return inTransaction(db, async (tx) => {
    const [course] = await tx.select().from(courses).where(eq(courses.id, courseId)).for("update");

    if (!course || course.status !== "published") {
      throw new PlatformError("not_found", "Course was not found.");
    }

    const [existing] = await tx
      .select()
      .from(courseEnrollments)
      .where(
        and(eq(courseEnrollments.studentId, viewer.id), eq(courseEnrollments.courseId, courseId)),
      )
      .limit(1);

    if (existing) return existing;

    const enrollment = {
      id: crypto.randomUUID(),
      studentId: viewer.id,
      courseId,
      joinedAt: new Date(),
    };

    await tx.insert(courseEnrollments).values(enrollment);

    return enrollment;
  });
}

async function requireLessonAccess(db: Db, viewer: Viewer, courseId: string, lessonId: string) {
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId)).for("update");

  if (!course || course.status !== "published") {
    throw new PlatformError("not_found", "Course was not found.");
  }

  const enrollment = await requireEnrollment(db, viewer, courseId);

  const [result] = await db
    .select({ lesson: courseLessons })
    .from(courseLessons)
    .innerJoin(courseModules, eq(courseLessons.moduleId, courseModules.id))
    .where(and(eq(courseLessons.id, lessonId), eq(courseModules.courseId, courseId)))
    .limit(1);

  if (!result) {
    throw new PlatformError("not_found", "Lesson was not found.");
  }

  return { enrollment, lesson: result.lesson };
}

export async function openLesson(db: Database, viewer: Viewer, courseId: string, lessonId: string) {
  return inTransaction(db, async (tx) => {
    const { lesson } = await requireLessonAccess(tx, viewer, courseId, lessonId);

    return lesson;
  });
}

export async function completeLesson(
  db: Database,
  viewer: Viewer,
  courseId: string,
  lessonId: string,
) {
  return inTransaction(db, async (tx) => {
    const { enrollment } = await requireLessonAccess(tx, viewer, courseId, lessonId);

    const [existing] = await tx
      .select()
      .from(courseLessonProgress)
      .where(
        and(
          eq(courseLessonProgress.enrollmentId, enrollment.id),
          eq(courseLessonProgress.lessonId, lessonId),
        ),
      )
      .limit(1);

    if (existing) return existing;

    const progress = {
      id: crypto.randomUUID(),
      enrollmentId: enrollment.id,
      lessonId,
      completedAt: new Date(),
    };

    await tx.insert(courseLessonProgress).values(progress);

    return progress;
  });
}

export async function listMyCourses(db: Database, viewer: Viewer) {
  const enrollments = await db
    .select({
      enrollment: courseEnrollments,
      course: courses,
    })
    .from(courseEnrollments)
    .innerJoin(courses, eq(courseEnrollments.courseId, courses.id))
    .where(and(eq(courseEnrollments.studentId, viewer.id), eq(courses.status, "published")))
    .orderBy(asc(courses.title));

  if (enrollments.length === 0) return [];

  const courseIds = enrollments.map((row) => row.course.id);

  const enrollmentIds = enrollments.map((row) => row.enrollment.id);

  const lessons = await db
    .select({
      id: courseLessons.id,
      title: courseLessons.title,
      courseId: courseModules.courseId,
    })
    .from(courseLessons)
    .innerJoin(courseModules, eq(courseLessons.moduleId, courseModules.id))
    .where(inArray(courseModules.courseId, courseIds))
    .orderBy(asc(courseModules.position), asc(courseLessons.position));

  const progress = await db
    .select()
    .from(courseLessonProgress)
    .where(inArray(courseLessonProgress.enrollmentId, enrollmentIds));

  return enrollments.map(({ enrollment, course }) => {
    const courseLessonList = lessons.filter((lesson) => lesson.courseId === course.id);

    const completedIds = new Set(
      progress.filter((row) => row.enrollmentId === enrollment.id).map((row) => row.lessonId),
    );

    const totalLessons = courseLessonList.length;

    const completedLessons = courseLessonList.filter((lesson) =>
      completedIds.has(lesson.id),
    ).length;

    const nextLesson = courseLessonList.find((lesson) => !completedIds.has(lesson.id)) ?? null;

    return {
      course,
      joinedAt: enrollment.joinedAt,
      totalLessons,
      completedLessons,
      progressPercentage:
        totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100),
      nextLesson,
    };
  });
}
