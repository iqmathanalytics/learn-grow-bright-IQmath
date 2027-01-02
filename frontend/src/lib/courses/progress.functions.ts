import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Database } from "@/server/db";
import type { Viewer } from "@/server/platform/viewer";

const courseInput = z
  .object({
    courseId: z.string().uuid(),
  })
  .strict();

const lessonInput = z
  .object({
    courseId: z.string().uuid(),
    lessonId: z.string().uuid(),
  })
  .strict();

async function forStudent<T>(work: (db: Database, viewer: Viewer) => Promise<T>) {
  const { runAction } = await import("@/server/platform/errors");

  return runAction(async () => {
    const { requireViewer } = await import("@/server/platform/viewer");
    const { getDb } = await import("@/server/db");

    const viewer = await requireViewer();

    return work(await getDb(), viewer);
  });
}

export const joinCourseFn = createServerFn({
  method: "POST",
})
  .validator(courseInput)
  .handler(async ({ data }) => {
    const { joinCourse } = await import("@/server/courses/progress");

    return forStudent((db, viewer) => joinCourse(db, viewer, data.courseId));
  });

export const openLessonFn = createServerFn({
  method: "GET",
})
  .validator(lessonInput)
  .handler(async ({ data }) => {
    const { openLesson } = await import("@/server/courses/progress");

    return forStudent((db, viewer) => openLesson(db, viewer, data.courseId, data.lessonId));
  });

export const completeLessonFn = createServerFn({
  method: "POST",
})
  .validator(lessonInput)
  .handler(async ({ data }) => {
    const { completeLesson } = await import("@/server/courses/progress");

    return forStudent((db, viewer) => completeLesson(db, viewer, data.courseId, data.lessonId));
  });

export const listMyCoursesFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const { listMyCourses } = await import("@/server/courses/progress");

  return forStudent(listMyCourses);
});
