-- Questions-réponses sous les leçons (comme sur Udemy) : les apprenants posent leurs questions,
-- le créateur et les autres apprenants répondent.
CREATE TABLE IF NOT EXISTS lesson_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 3 AND 2000),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_questions_lesson_idx ON lesson_questions(lesson_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lesson_questions_author_idx ON lesson_questions(author_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lesson_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES lesson_questions(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_answers_question_idx ON lesson_answers(question_id, created_at);
