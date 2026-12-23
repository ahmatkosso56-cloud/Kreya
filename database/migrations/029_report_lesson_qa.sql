-- Les questions et réponses sous les leçons peuvent être signalées à l'équipe Kreya.
ALTER TABLE content_reports DROP CONSTRAINT IF EXISTS content_reports_target_type_check;
ALTER TABLE content_reports ADD CONSTRAINT content_reports_target_type_check
  CHECK (target_type IN ('product', 'course', 'community_group', 'community_post', 'community_comment', 'review', 'lesson_question', 'lesson_answer'));
