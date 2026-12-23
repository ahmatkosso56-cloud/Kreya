-- Notes personnelles sous les leçons (comme sur Udemy) : chaque apprenant prend ses notes,
-- avec le moment de la vidéo s'il y en a une. Elles ne sont visibles que par leur auteur.
CREATE TABLE IF NOT EXISTS lesson_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  position_seconds INTEGER CHECK (position_seconds IS NULL OR position_seconds BETWEEN 0 AND 86400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_notes_user_lesson_idx ON lesson_notes(user_id, lesson_id, created_at);
