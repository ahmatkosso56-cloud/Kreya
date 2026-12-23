import { CommunityGroup } from '@/types/community';

export const demoGroups: CommunityGroup[] = [
  {
    id: 'group-createurs-mobiles',
    ownerId: 'kreya-demo',
    name: 'Créateurs mobiles Afrique',
    description: 'Entraide, retours et stratégies concrètes pour développer son activité depuis un téléphone.',
    visibility: 'public',
    accent: '#164C3A',
    memberIds: ['kreya-demo'],
    joinRequested: false,
    joinRequests: [],
    createdAt: '2026-06-01T10:00:00.000Z',
    posts: [
      {
        id: 'post-demo-1',
        authorId: 'kreya-demo',
        authorName: 'Aïcha Digital',
        content: 'Bienvenue ! Présente ton projet et le résultat que tu veux atteindre ce mois-ci. 👋🏾',
        createdAt: '2026-06-18T09:00:00.000Z',
        likedBy: [],
        comments: [],
        pinned: true,
      },
    ],
  },
  {
    id: 'group-cercle-pro',
    ownerId: 'kreya-demo',
    name: 'Le Cercle Pro',
    description: 'Une communauté privée pour avancer chaque semaine avec des objectifs et des retours personnalisés.',
    visibility: 'private',
    accent: '#3976C4',
    memberIds: ['kreya-demo'],
    joinRequested: false,
    joinRequests: [],
    createdAt: '2026-06-05T10:00:00.000Z',
    posts: [],
  },
];
