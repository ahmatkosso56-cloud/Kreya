import { useState } from 'react';
import { Pressable, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { palette, softShadow } from '@/constants/kreya-theme';
import type { Mention } from '@/types/community';

/** Personne qu’on peut citer : un membre de la communauté. */
export type MentionCandidate = { userId: string; name: string };

const MAX_SUGGESTIONS = 5;
/** « @Ma » en fin de texte : la recherche en cours (lettres, chiffres, tirets, apostrophes, un espace au plus). */
const TRAILING_QUERY = /(^|\s)@([\p{L}\p{N}'’-]{0,24}(?: [\p{L}\p{N}'’-]{0,24})?)$/u;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Une mention se termine avant une lettre ou un chiffre : « @Awa » ne cite pas « Awa Diop ». */
const MENTION_END = '(?![\\p{L}\\p{N}])';

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');

/** Texte saisi en cours après « @ », ou null s’il n’y a pas de mention à compléter. */
export function mentionQuery(text: string) {
  const match = TRAILING_QUERY.exec(text);
  return match ? match[2] : null;
}

/**
 * Gère les mentions d’un champ de saisie : suggestions quand on tape « @ »,
 * insertion du nom choisi, et liste des personnes encore citées au moment d’envoyer.
 */
export function useMentionDraft(candidates: MentionCandidate[], selfId?: string) {
  const [picked, setPicked] = useState<Mention[]>([]);

  function suggestionsFor(text: string) {
    const query = mentionQuery(text);
    if (query === null) return [];
    const needle = fold(query);
    return candidates
      .filter((candidate) => candidate.userId !== selfId && fold(candidate.name).split(/\s+/).some((part, index, parts) => part.startsWith(needle) || parts.slice(index).join(' ').startsWith(needle)))
      .slice(0, MAX_SUGGESTIONS);
  }

  /** Remplace « @Ma » par « @Mariam Diallo » et retient la personne. */
  function pick(text: string, candidate: MentionCandidate) {
    setPicked((list) => list.some((item) => item.userId === candidate.userId) ? list : [...list, { userId: candidate.userId, name: candidate.name }]);
    return text.replace(TRAILING_QUERY, (_match, before: string) => `${before}@${candidate.name} `);
  }

  /** Personnes encore citées dans le texte final (on a pu effacer une mention). */
  function mentionsIn(text: string) {
    return picked.filter((item) => new RegExp(`@${escapeRegExp(item.name)}${MENTION_END}`, 'iu').test(text));
  }

  return { suggestionsFor, pick, mentionsIn, reset: () => setPicked([]), seed: (mentions: Mention[]) => setPicked(mentions) };
}

/** Liste des membres proposés sous le champ quand on tape « @ ». */
export function MentionSuggestions({ suggestions, onPick }: { suggestions: MentionCandidate[]; onPick: (candidate: MentionCandidate) => void }) {
  if (!suggestions.length) return null;
  return (
    <View accessibilityRole="menu" accessibilityLabel="Membres à mentionner" style={{ borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow, overflow: 'hidden' }}>
      <Text style={{ paddingHorizontal: 12, paddingTop: 9, paddingBottom: 4, color: palette.muted, fontSize: 11, fontWeight: '900', letterSpacing: 0.3 }}>MENTIONNER</Text>
      {suggestions.map((candidate) => (
        <Pressable key={candidate.userId} accessibilityRole="menuitem" accessibilityLabel={`Mentionner ${candidate.name}`} onPress={() => onPick(candidate)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: pressed ? palette.greenSoft : palette.white })}>
          <Avatar name={candidate.name} size={28} />
          <Text numberOfLines={1} style={{ flex: 1, color: palette.ink, fontSize: 14, fontWeight: '800' }}>{candidate.name}</Text>
          <Text style={{ color: palette.green, fontSize: 13, fontWeight: '900' }}>@</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Texte d’un message avec les « @Nom » cités mis en valeur (en plus fort quand c’est moi). */
export function MentionText({ content, mentions, userId, style }: { content: string; mentions?: Mention[]; userId?: string; style?: StyleProp<TextStyle> }) {
  const names = [...new Map((mentions ?? []).map((item) => [item.name.toLocaleLowerCase('fr'), item])).values()].sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return <Text selectable style={style}>{content}</Text>;
  const pattern = new RegExp(`(@(?:${names.map((item) => escapeRegExp(item.name)).join('|')})${MENTION_END})`, 'giu');
  const parts = content.split(pattern);
  return (
    <Text selectable style={style}>
      {parts.map((part, index) => {
        const mention = index % 2 === 1 ? names.find((item) => `@${item.name}`.toLocaleLowerCase('fr') === part.toLocaleLowerCase('fr')) : undefined;
        if (!mention) return part;
        const isMe = mention.userId === userId;
        return <Text key={index} style={{ color: isMe ? '#7A5A0C' : palette.green, backgroundColor: isMe ? '#FBF0D2' : palette.greenSoft, fontWeight: '900', borderRadius: 6 }}>{part}</Text>;
      })}
    </Text>
  );
}

/** Vrai si ce message me cite : on le signale comme sur Discord. */
export const mentionsMe = (mentions: Mention[] | undefined, userId?: string) => Boolean(userId && mentions?.some((item) => item.userId === userId));
