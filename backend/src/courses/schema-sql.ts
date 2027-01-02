export const COURSE_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(36) PRIMARY KEY NOT NULL,
    slug VARCHAR(191) NOT NULL,
    title VARCHAR(191) NOT NULL,
    summary VARCHAR(300) NOT NULL,
    description TEXT NOT NULL,
    topic VARCHAR(191) NOT NULL,
    level VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY courses_slug_idx (slug),
    KEY courses_status_idx (status)
  )`,

  `CREATE TABLE IF NOT EXISTS course_modules (
    id VARCHAR(36) PRIMARY KEY NOT NULL,
    course_id VARCHAR(36) NOT NULL,
    title VARCHAR(191) NOT NULL,
    position INT NOT NULL,
    UNIQUE KEY course_modules_position_idx (course_id, position),
    CONSTRAINT course_modules_course_fk
      FOREIGN KEY (course_id) REFERENCES courses(id)
      ON DELETE CASCADE
  )`,

  `CREATE TABLE IF NOT EXISTS course_lessons (
    id VARCHAR(36) PRIMARY KEY NOT NULL,
    module_id VARCHAR(36) NOT NULL,
    title VARCHAR(191) NOT NULL,
    content TEXT NOT NULL,
    position INT NOT NULL,
    video_service VARCHAR(32),
    video_id VARCHAR(191),
    UNIQUE KEY course_lessons_position_idx (module_id, position),
    CONSTRAINT course_lessons_module_fk
      FOREIGN KEY (module_id) REFERENCES course_modules(id)
      ON DELETE CASCADE
  )`,
];

export const COURSE_PROGRESS_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS course_enrollments (
    id VARCHAR(36) PRIMARY KEY NOT NULL,
    student_id VARCHAR(36) NOT NULL,
    course_id VARCHAR(36) NOT NULL,
    joined_at DATETIME(3) NOT NULL,
    UNIQUE KEY course_enrollments_student_course_idx (student_id, course_id),
    KEY course_enrollments_course_idx (course_id),
    CONSTRAINT course_enrollments_student_fk
      FOREIGN KEY (student_id) REFERENCES users(id)
      ON DELETE CASCADE,
    CONSTRAINT course_enrollments_course_fk
      FOREIGN KEY (course_id) REFERENCES courses(id)
      ON DELETE CASCADE
  )`,

  `CREATE TABLE IF NOT EXISTS course_lesson_progress (
    id VARCHAR(36) PRIMARY KEY NOT NULL,
    enrollment_id VARCHAR(36) NOT NULL,
    lesson_id VARCHAR(36) NOT NULL,
    completed_at DATETIME(3) NOT NULL,
    UNIQUE KEY course_lesson_progress_enrollment_lesson_idx (enrollment_id, lesson_id),
    CONSTRAINT course_lesson_progress_enrollment_fk
      FOREIGN KEY (enrollment_id) REFERENCES course_enrollments(id)
      ON DELETE CASCADE
  )`,
];
