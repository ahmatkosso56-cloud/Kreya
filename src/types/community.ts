export type GroupVisibility = 'public' | 'private' | 'premium';

export type CommunityComment = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
};

export type CommunityPost = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  likedBy: string[];
  comments: CommunityComment[];
  pinned: boolean;
};

export type CommunityGroup = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility: GroupVisibility;
  accent: string;
  memberIds: string[];
  /** Ma demande d’adhésion attend une réponse. */
  joinRequested: boolean;
  /** Demandes à traiter, visibles uniquement par le propriétaire. */
  joinRequests: { userId: string; name: string; createdAt: string }[];
  posts: CommunityPost[];
  createdAt: string;
};

export type CommunityLevel = { level: number; name: string; minPoints: number };

export type LeaderboardEntry = { userId: string; name: string; points: number; totalPoints: number; level: number; rank: number };

export type CommunityLeaderboard = {
  period: '7d' | '30d' | 'all';
  entries: LeaderboardEntry[];
  /** Ma place, même hors du top. */
  me: LeaderboardEntry | null;
  levels: CommunityLevel[];
};
