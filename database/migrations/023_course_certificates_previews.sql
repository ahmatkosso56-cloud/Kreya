-- Formations : objectifs, prérequis, leçons en aperçu gratuit et certificats de réussite.

ALTER TABLE courses ADD COLUMN IF NOT EXISTS learning_outcomes JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE courses ADD COLUMN IF NOT EXISTS requirements JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Une leçon en aperçu se regarde sans acheter la formation.
ALTER TABLE course_lessons ADD COLUMN IF NOT EXISTS is_preview BOOLEAN NOT NULL DEFAULT false;

-- Le certificat garde les noms du jour où il a été obtenu : sa page de vérification ne change pas ensuite.
CREATE TABLE IF NOT EXISTS course_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  learner_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  lesson_count INTEGER NOT NULL CHECK (lesson_count > 0),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, course_id)
);
CREATE INDEX IF NOT EXISTS course_certificates_user_idx ON course_certificates(user_id, issued_at DESC);
