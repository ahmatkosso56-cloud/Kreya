export type GroupVisibility = 'public' | 'private' | 'premium';
export type MemberRole = 'owner' | 'moderator' | 'member';

/** Emojis de réaction proposés sous un message. */
export const reactionEmojis = ['👍', '😂', '🔥', '👏', '🙏', '🎉'] as const;
export type ReactionEmoji = (typeof reactionEmojis)[number];
export type PostReaction = { emoji: ReactionEmoji; userIds: string[] };

/** Un salon de discussion. `id: null` désigne « général », qui existe toujours. */
export type CommunityChannel = { id: string | null; name: string; emoji: string; staffOnly: boolean };
export const generalChannel: CommunityChannel = { id: null, name: 'général', emoji: '#', staffOnly: false };

export type CommunityBan = { userId: string; name: string; bannedAt: string };

export type CommunityMember = { userId: string; name: string; role: MemberRole; joinedAt: string; level: number; totalPoints: number };

/** Membre cité avec « @Nom » dans un message ou un commentaire. */
export type Mention = { userId: string; name: string };

export type CommunityComment = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  mentions?: Mention[];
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
  /** Salon du message ; absent ou null : « général ». */
  channelId?: string | null;
  /** Date de la dernière modification par l’auteur. */
  editedAt?: string | null;
  reactions?: PostReaction[];
  mentions?: Mention[];
};

export type CommunityGroup = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility: GroupVisibility;
  /** Prix de l’accès à vie pour une communauté premium (0 sinon). */
  price?: number;
  currency?: string;
  /** Nom de l’animateur. */
  ownerName?: string;
  /** Communauté premium : j’ai déjà payé l’accès (même si je l’ai quittée). */
  hasPaidAccess?: boolean;
  accent: string;
  memberIds: string[];
  /** Ma demande d’adhésion attend une réponse. */
  joinRequested: boolean;
  /** Demandes à traiter, visibles uniquement par le propriétaire. */
  joinRequests: { userId: string; name: string; createdAt: string }[];
  posts: CommunityPost[];
  /** Salons créés en plus de « général », dans l’ordre. */
  channels?: CommunityChannel[];
  /** Mon rôle dans le groupe, ou null si je n’en suis pas membre. */
  myRole?: MemberRole | null;
  /** Nombre total de messages ; `posts` peut n’en contenir qu’un aperçu. */
  postCount?: number;
  /** Vrai si `posts` contient les derniers messages, et pas seulement un aperçu. */
  detailed?: boolean;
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
