import type { CommunityLevel } from '@/types/community';

/** Points : publication 2, commentaire 1, « j’aime » reçu 1. Le niveau dépend des points cumulés. */
export const communityLevels: CommunityLevel[] = [
  { level: 1, name: 'Nouveau', minPoints: 0 },
  { level: 2, name: 'Curieux', minPoints: 5 },
  { level: 3, name: 'Actif', minPoints: 20 },
  { level: 4, name: 'Contributeur', minPoints: 65 },
  { level: 5, name: 'Pilier', minPoints: 155 },
  { level: 6, name: 'Mentor', minPoints: 515 },
  { level: 7, name: 'Expert', minPoints: 2015 },
  { level: 8, name: 'Légende', minPoints: 8015 },
  { level: 9, name: 'Icône', minPoints: 33015 },
];

export function levelFor(totalPoints: number) {
  return [...communityLevels].reverse().find((entry) => totalPoints >= entry.minPoints) ?? communityLevels[0];
}
