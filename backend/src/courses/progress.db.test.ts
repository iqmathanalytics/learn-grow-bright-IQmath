import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminSessionUser } from "@/lib/admin-types";
import { addUser, openTestDatabase } from "@/server/test/database";

import { saveCourse, publishCourse, unpublishCourse, type CourseInput } from "./courses";

import { joinCourse, openLesson, completeLesson, listMyCourses } from "./progress";

let test: Awaited<ReturnType<typeof openTestDatabase>>;

const staff: AdminSessionUser = {
  id: crypto.randomUUID(),
  name: "Course Editor",
  email: "editor@example.test",
  role: "content_editor",
};

const input: CourseInput = {
  title: "Java Programming",
  slug: "java-progress",
  summary: "Learn Java",
  description: "Java fundamentals",
  topic: "Programming",
  level: "Beginner",
  modules: [
    {
      title: "Java Basics",
      lessons: [
        {
          title: "Variables",
          content: "Private lesson content",
          videoService: "youtube",
          videoId: "dQw4w9WgXcQ",
        },
        {
          title: "Data Types",
          content: "Learn data types",
          videoService: null,
          videoId: null,
        },
      ],
    },
  ],
};

beforeAll(async () => {
  test = await openTestDatabase();
});

afterAll(async () => {
  await test.close();
});

async function setupCourse(published = true) {
  const data = {
    ...input,
    slug: `java-${crypto.randomUUID()}`,
  };

  const course = await saveCourse(test.db, staff, data);

  if (published) {
    await publishCourse(test.db, staff, course.id);
  }

  const module = course.modules[0];
  const first = module?.lessons[0];
  const second = module?.lessons[1];

  if (!module || !first || !second) {
    throw new Error("Missing test lessons");
  }

  return { course, module, first, second, data };
}

describe("Course enrollment and access", () => {
  it("joins the same course only once", async () => {
    const { course } = await setupCourse();
    const student = await addUser(test.db, "Student One");

    const first = await joinCourse(test.db, student, course.id);
    const second = await joinCourse(test.db, student, course.id);

    expect(second).toEqual(first);
    expect(await listMyCourses(test.db, student)).toHaveLength(1);
  });

  it("refuses lesson access without enrollment", async () => {
    const { course, first } = await setupCourse();
    const student = await addUser(test.db, "Student Two");

    await expect(openLesson(test.db, student, course.id, first.id)).rejects.toMatchObject({
      code: "forbidden",
    });

    await expect(completeLesson(test.db, student, course.id, first.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("returns content and video to an enrolled student", async () => {
    const { course, first } = await setupCourse();
    const student = await addUser(test.db, "Student Three");

    await joinCourse(test.db, student, course.id);

    const lesson = await openLesson(test.db, student, course.id, first.id);

    expect(lesson.content).toBe("Private lesson content");
    expect(lesson.videoService).toBe("youtube");
    expect(lesson.videoId).toBe("dQw4w9WgXcQ");
  });

  it("refuses draft courses even after enrollment", async () => {
    const { course, first } = await setupCourse();
    const student = await addUser(test.db, "Draft Student");

    await joinCourse(test.db, student, course.id);
    await unpublishCourse(test.db, staff, course.id);

    await expect(joinCourse(test.db, student, course.id)).rejects.toMatchObject({
      code: "not_found",
    });

    await expect(openLesson(test.db, student, course.id, first.id)).rejects.toMatchObject({
      code: "not_found",
    });

    await expect(completeLesson(test.db, student, course.id, first.id)).rejects.toMatchObject({
      code: "not_found",
    });

    expect(await listMyCourses(test.db, student)).toEqual([]);
  });
});

describe("Student progress", () => {
  it("allows students to change only their own progress", async () => {
    const { course, first, second } = await setupCourse();
    const alice = await addUser(test.db, "Alice");
    const bob = await addUser(test.db, "Bob");

    await joinCourse(test.db, alice, course.id);
    await joinCourse(test.db, bob, course.id);

    await completeLesson(test.db, alice, course.id, first.id);

    expect(await listMyCourses(test.db, bob)).toMatchObject([{ completedLessons: 0 }]);

    await completeLesson(test.db, bob, course.id, second.id);

    expect(await listMyCourses(test.db, alice)).toMatchObject([
      {
        completedLessons: 1,
        nextLesson: { id: second.id },
      },
    ]);

    expect(await listMyCourses(test.db, bob)).toMatchObject([
      {
        completedLessons: 1,
        nextLesson: { id: first.id },
      },
    ]);
  });

  it("returns the first unfinished lesson", async () => {
    const { course, first, second } = await setupCourse();
    const student = await addUser(test.db, "Next Student");

    await joinCourse(test.db, student, course.id);

    expect(await listMyCourses(test.db, student)).toMatchObject([
      {
        progressPercentage: 0,
        nextLesson: { id: first.id },
      },
    ]);

    await completeLesson(test.db, student, course.id, first.id);

    expect(await listMyCourses(test.db, student)).toMatchObject([
      {
        progressPercentage: 50,
        nextLesson: { id: second.id },
      },
    ]);

    await completeLesson(test.db, student, course.id, second.id);

    expect(await listMyCourses(test.db, student)).toMatchObject([
      {
        progressPercentage: 100,
        nextLesson: null,
      },
    ]);
  });

  it("does not count repeated completion twice", async () => {
    const { course, first } = await setupCourse();
    const student = await addUser(test.db, "Repeat Student");

    await joinCourse(test.db, student, course.id);

    const a = await completeLesson(test.db, student, course.id, first.id);

    const b = await completeLesson(test.db, student, course.id, first.id);

    expect(b).toEqual(a);

    expect(await listMyCourses(test.db, student)).toMatchObject([{ completedLessons: 1 }]);
  });
});

describe("Course progress regression", () => {
  it("preserves progress when staff saves a course again", async () => {
    const { course, module, first, second, data } = await setupCourse();

    const student = await addUser(test.db, "Edit Student");

    await joinCourse(test.db, student, course.id);

    const completed = await completeLesson(test.db, student, course.id, first.id);

    await saveCourse(test.db, staff, {
      ...data,
      id: course.id,
      title: "Updated Java Programming",
      modules: [
        {
          id: module.id,
          title: module.title,
          lessons: [
            {
              id: first.id,
              title: first.title,
              content: "Updated lesson content",
              videoService: "youtube",
              videoId: "dQw4w9WgXcQ",
            },
            {
              id: second.id,
              title: second.title,
              content: second.content,
              videoService: null,
              videoId: null,
            },
          ],
        },
      ],
    });

    expect(await listMyCourses(test.db, student)).toMatchObject([
      {
        totalLessons: 2,
        completedLessons: 1,
        progressPercentage: 50,
        nextLesson: { id: second.id },
      },
    ]);

    expect(await completeLesson(test.db, student, course.id, first.id)).toEqual(completed);
  });

  it("excludes deleted lessons from progress calculations", async () => {
    const { course, module, first, second, data } = await setupCourse();

    const student = await addUser(test.db, "Delete Student");

    await joinCourse(test.db, student, course.id);
    await completeLesson(test.db, student, course.id, first.id);

    await saveCourse(test.db, staff, {
      ...data,
      id: course.id,
      modules: [
        {
          id: module.id,
          title: module.title,
          lessons: [
            {
              id: second.id,
              title: second.title,
              content: second.content,
              videoService: null,
              videoId: null,
            },
          ],
        },
      ],
    });

    expect(await listMyCourses(test.db, student)).toMatchObject([
      {
        totalLessons: 1,
        completedLessons: 0,
        progressPercentage: 0,
        nextLesson: { id: second.id },
      },
    ]);
  });

  it("refuses lessons belonging to another course", async () => {
    const a = await setupCourse();
    const b = await setupCourse();

    const student = await addUser(test.db, "Cross Course Student");

    await joinCourse(test.db, student, a.course.id);

    await expect(openLesson(test.db, student, a.course.id, b.first.id)).rejects.toMatchObject({
      code: "not_found",
    });

    await expect(completeLesson(test.db, student, a.course.id, b.first.id)).rejects.toMatchObject({
      code: "not_found",
    });

    expect(await listMyCourses(test.db, student)).toMatchObject([{ completedLessons: 0 }]);
  });
});
