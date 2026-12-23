export type ModeratedType = 'product' | 'course' | 'community_group' | 'community_post' | 'community_comment' | 'review' | 'lesson_question' | 'lesson_answer' | 'direct_message';

/** Condition SQL : écarte les contenus restreints par la modération. `idExpression` est toujours écrit dans le code. */
export function notRestricted(type: ModeratedType, idExpression: string) {
  return `NOT EXISTS (
    SELECT 1 FROM content_moderation moderation
    WHERE moderation.target_type = '${type}' AND moderation.target_id = ${idExpression}::text AND moderation.status = 'restricted'
  )`;
}
