export type MessagePerson = { id: string; name: string; role: 'client' | 'creator' | 'admin'; shopSlug: string | null; active: boolean };

export type DirectMessage = { id: string; senderId: string; content: string; createdAt: string };

export type ConversationSummary = {
  id: string;
  other: MessagePerson;
  lastMessage: DirectMessage | null;
  unreadCount: number;
  lastMessageAt: string;
};

export type ConversationThread = {
  id: string;
  other: MessagePerson;
  messages: DirectMessage[];
  hasMore: boolean;
  /** Dernière lecture de l’autre personne : les messages envoyés avant sont « Vu ». */
  otherReadAt: string;
  /** Faux si l’une des deux personnes a bloqué l’autre, ou si son compte n’est plus actif. */
  canReply: boolean;
};
