-- Quiz à choix multiples sous les leçons (comme sur Udemy).
CREATE TABLE IF NOT EXISTS lesson_quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  prompt TEXT NOT NULL CHECK (char_length(prompt) BETWEEN 3 AND 300),
  options TEXT[] NOT NULL CHECK (cardinality(options) BETWEEN 2 AND 6),
  correct_index INTEGER NOT NULL CHECK (correct_index >= 0 AND correct_index < cardinality(options)),
  explanation TEXT NOT NULL DEFAULT '' CHECK (char_length(explanation) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lesson_quiz_questions_position ON lesson_quiz_questions(lesson_id, position);

-- Résultat de chaque apprenant : meilleure note, dernière note et nombre d'essais.
CREATE TABLE IF NOT EXISTS lesson_quiz_results (
  lesson_id UUID NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  best_score INTEGER NOT NULL CHECK (best_score >= 0),
  last_score INTEGER NOT NULL CHECK (last_score >= 0),
  total INTEGER NOT NULL CHECK (total > 0),
  attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts > 0),
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (lesson_id, user_id)
);
