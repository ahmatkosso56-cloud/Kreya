export type LivePhase = 'upcoming' | 'live' | 'ended' | 'cancelled';
export type LiveMeeting = 'kreya' | 'external';

export type LiveEvent = {
  id: string;
  title: string;
  description: string;
  status: 'draft' | 'published' | 'cancelled' | 'archived';
  phase: LivePhase;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  price: number;
  currency: string;
  creatorId: string;
  creatorName: string;
  creatorSlug: string | null;
  community: { id: string; name: string } | null;
  capacity: number | null;
  registeredCount: number;
  isRegistered: boolean;
  /** Membre de la communauté du live (toujours vrai pour un live public). */
  isMember: boolean;
  isOwner: boolean;
  /** Lien de la salle : donné aux inscrits seulement, 15 minutes avant le début. */
  joinUrl: string | null;
  /** Le lien s’ouvrira à cette heure-là pour les inscrits. */
  joinOpensAt: string;
  replayUrl: string | null;
  hasReplay: boolean;
  meeting: LiveMeeting;
};

export type LiveInput = {
  title: string;
  description: string;
  startsAt: string;
  durationMinutes: number;
  price: number;
  communityId?: string | null;
  capacity?: number | null;
  meeting: LiveMeeting;
  meetingUrl?: string;
  publish?: boolean;
};

/** Ce que le créateur voit en plus sur ses lives. */
export type CreatorLive = LiveEvent & { meetingUrl: string; attendees: { id: string; name: string }[] };
