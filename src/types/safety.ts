export type ReportTargetType = 'product' | 'course' | 'community_group' | 'community_post' | 'community_comment' | 'review' | 'lesson_question' | 'lesson_answer' | 'direct_message';
export type ReportReason = 'scam' | 'inappropriate' | 'harassment' | 'copyright' | 'misinformation' | 'other';
export type BlockedUser = { id: string; name: string; blockedAt: string };
