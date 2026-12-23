import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { LevelBadge } from '@/components/community/level-badge';
import { MentionSuggestions, MentionText, mentionsMe, useMentionDraft, type MentionCandidate } from '@/components/community/mentions';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import { relativeTime } from '@/utils/relative-time';
import { generalChannel, reactionEmojis, type CommunityChannel, type CommunityGroup, type CommunityPost, type MemberRole, type Mention, type ReactionEmoji } from '@/types/community';

const relative = relativeTime;

type Props = {
  group: CommunityGroup;
  userId?: string;
  userName?: string;
  canPost: boolean;
  canModerate: boolean;
  levels: Map<string, number>;
  roles: Map<string, MemberRole>;
  now: number;
  channel: string | null;
  onChannel: (channelId: string | null) => void;
  onCreateChannel: (input: { name: string; emoji: string; staffOnly: boolean }) => Promise<void>;
  onDeleteChannel: (channel: CommunityChannel) => void;
  /** Membres qu’on peut citer avec « @ ». */
  members: MentionCandidate[];
  onPublish: (content: string, channelId: string | null, mentions: Mention[]) => Promise<void>;
  onLike: (postId: string) => void;
  onReact: (postId: string, emoji: ReactionEmoji) => void;
  onPin: (post: CommunityPost) => void;
  onEdit: (post: CommunityPost, content: string, mentions: Mention[]) => Promise<void>;
  onDelete: (post: CommunityPost) => void;
  /** Messages non lus par salon (clé : id du salon, « general » pour général). */
  unread: Map<string, number>;
  /** Vrai si le serveur a des messages plus anciens que ceux affichés. */
  hasOlder: boolean;
  onLoadOlder: () => Promise<void>;
};

const channelEmojis = ['#', '📣', '👋', '💬', '❓', '🎯', '💡', '🏆', '📚', '🎥', '🛍️', '🎉'];

export function GroupFeed({ group, userId, userName, canPost, canModerate, levels, roles, now, channel, onChannel, onCreateChannel, onDeleteChannel, members, onPublish, onLike, onReact, onPin, onEdit, onDelete, unread, hasOlder, onLoadOlder }: Props) {
  const [content, setContent] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const composerMentions = useMentionDraft(members, userId);
  const editMentions = useMentionDraft(members, userId);
  const composerSuggestions = composerMentions.suggestionsFor(content);

  async function loadOlder() {
    setIsLoadingOlder(true); setOlderError(null);
    try { await onLoadOlder(); }
    catch (caught) { setOlderError(caught instanceof Error ? caught.message : 'Chargement impossible.'); }
    finally { setIsLoadingOlder(false); }
  }

  async function saveEdit(post: CommunityPost) {
    if (!editing || editing.draft.trim().length < 2) return;
    setIsSaving(true); setEditError(null);
    try { await onEdit(post, editing.draft.trim(), editMentions.mentionsIn(editing.draft)); setEditing(null); }
    catch (caught) { setEditError(caught instanceof Error ? caught.message : 'Modification impossible.'); }
    finally { setIsSaving(false); }
  }
  const ready = content.trim().length >= 2;
  const channels = [generalChannel, ...(group.channels ?? [])];
  const current = channels.find((item) => item.id === channel) ?? generalChannel;
  const posts = group.posts.filter((post) => (post.channelId ?? null) === current.id);
  const counts = new Map<string | null, number>();
  for (const post of group.posts) counts.set(post.channelId ?? null, (counts.get(post.channelId ?? null) ?? 0) + 1);
  const canWriteHere = canPost && (!current.staffOnly || canModerate);

  async function publish() {
    if (!ready) return;
    setIsPosting(true);
    try { await onPublish(content.trim(), current.id, composerMentions.mentionsIn(content)); setContent(''); composerMentions.reset(); } finally { setIsPosting(false); }
  }

  return (
    <View style={{ gap: 14 }}>
      <ChannelBar channels={channels} current={current} counts={counts} unread={unread} canManage={canModerate} onChannel={onChannel} onCreate={onCreateChannel} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 18 }}>{current.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>{current.name}</Text>
          <Text style={{ color: palette.muted, fontSize: 12 }}>{current.staffOnly ? 'Annonces : seule l’équipe de la communauté publie ici.' : current.id ? 'Salon thématique' : 'Le salon de tout le monde'}</Text>
        </View>
        {canModerate && current.id ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer le salon ${current.name}`} hitSlop={8} onPress={() => onDeleteChannel(current)} style={{ padding: 6 }}>
            <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '900' }}>Supprimer</Text>
          </Pressable>
        ) : null}
      </View>

      {canWriteHere ? (
        <View style={{ padding: 14, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Avatar name={userName ?? 'Moi'} size={38} />
            <TextInput accessibilityLabel="Nouvelle publication" value={content} onChangeText={setContent} placeholder={current.id ? `Écrire dans ${current.emoji} ${current.name}…` : 'Partage une idée, une question ou une victoire…'} placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={{ flex: 1, minHeight: 64, paddingTop: 8, color: palette.ink, fontSize: 15 }} />
          </View>
          <MentionSuggestions suggestions={composerSuggestions} onPick={(candidate) => setContent((text) => composerMentions.pick(text, candidate))} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: palette.muted, fontSize: 12 }}>+2 points · tape @ pour citer un membre</Text>
            <Pressable accessibilityRole="button" onPress={() => void publish()} disabled={!ready || isPosting} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 99, backgroundColor: ready ? palette.coral : '#C8CECA' }}>
              <Text style={{ color: palette.white, fontWeight: '900' }}>{isPosting ? 'Envoi…' : 'Publier'}</Text>
            </Pressable>
          </View>
        </View>
      ) : canPost ? (
        <Text style={{ padding: 14, borderRadius: 18, backgroundColor: palette.sand, color: palette.muted, textAlign: 'center' }}>📣 Tu peux lire et réagir ici ; l’équipe publie les annonces.</Text>
      ) : null}

      {posts.map((post) => {
        const liked = !!userId && post.likedBy.includes(userId);
        const level = levels.get(post.authorId);
        const role = post.authorId === group.ownerId ? 'owner' : roles.get(post.authorId);
        const reactions = post.reactions ?? [];
        const isMentioned = mentionsMe(post.mentions, userId);
        return (
          <View key={post.id} style={{ padding: 16, gap: 12, borderRadius: 22, backgroundColor: isMentioned ? '#FFFBEF' : palette.white, borderWidth: 1, borderColor: post.pinned || isMentioned ? palette.yellow : palette.line, borderLeftWidth: isMentioned ? 5 : 1, boxShadow: softShadow }}>
            {isMentioned ? <Text style={{ color: '#7A5A0C', fontSize: 12, fontWeight: '900' }}>@ On te mentionne dans ce message</Text> : null}
            {post.pinned ? <Pill label="📌 ÉPINGLÉE" tone="yellow" /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <View>
                <Avatar name={post.authorName} size={42} />
                {level ? <View style={{ position: 'absolute', right: -4, bottom: -4 }}><LevelBadge level={level} /></View> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName}</Text>
                  {role === 'owner' ? <Pill label="ANIMATEUR" tone="green" /> : role === 'moderator' ? <Pill label="MODÉRATEUR" tone="blue" /> : null}
                </View>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{relative(post.createdAt, now)}{post.editedAt ? ' · modifié' : ''}</Text>
              </View>
              {userId ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Actions sur le message" hitSlop={10} onPress={() => setMenuFor(menuFor === post.id ? null : post.id)} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: menuFor === post.id ? palette.ink : 'transparent' }}>
                  <Text style={{ color: menuFor === post.id ? palette.white : palette.muted, fontWeight: '900' }}>⋯</Text>
                </Pressable>
              ) : null}
            </View>
            {menuFor === post.id ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {canModerate ? <MenuAction label={post.pinned ? '📌 Détacher' : '📌 Épingler'} onPress={() => { setMenuFor(null); onPin(post); }} /> : null}
                {post.authorId === userId ? <MenuAction label="✎ Modifier" onPress={() => { setMenuFor(null); setEditError(null); editMentions.seed(post.mentions ?? []); setEditing({ id: post.id, draft: post.content }); }} /> : null}
                {post.authorId === userId || canModerate ? <MenuAction label="Supprimer" danger onPress={() => { setMenuFor(null); onDelete(post); }} /> : null}
                {post.authorId !== userId ? (
                  <Link href={{ pathname: '/report-content', params: { targetType: 'community_post', targetId: post.id, title: post.content.slice(0, 80) } } as unknown as Href} asChild>
                    <Pressable accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.sand }}>
                      <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '900' }}>⚑ Signaler</Text>
                    </Pressable>
                  </Link>
                ) : null}
              </View>
            ) : null}
            {editing?.id === post.id ? (
              <View style={{ gap: 8 }}>
                <TextInput accessibilityLabel="Modifier le message" value={editing.draft} onChangeText={(draft) => setEditing({ id: post.id, draft })} multiline autoFocus textAlignVertical="top" style={{ minHeight: 80, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.blue, color: palette.ink, fontSize: 15, lineHeight: 22 }} />
                <MentionSuggestions suggestions={editMentions.suggestionsFor(editing.draft)} onPick={(candidate) => setEditing({ id: post.id, draft: editMentions.pick(editing.draft, candidate) })} />
                {editError ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{editError}</Text> : null}
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                  <MenuAction label="Annuler" onPress={() => setEditing(null)} />
                  <Pressable accessibilityRole="button" disabled={isSaving || editing.draft.trim().length < 2} onPress={() => void saveEdit(post)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.blue, opacity: isSaving ? 0.6 : 1 }}>
                    <Text style={{ color: palette.white, fontSize: 13, fontWeight: '900' }}>{isSaving ? 'Enregistrement…' : 'Enregistrer'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <MentionText content={post.content} mentions={post.mentions} userId={userId} style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }} />
            )}
            {reactions.length || pickerFor === post.id ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {reactions.map((reaction) => {
                  const mine = !!userId && reaction.userIds.includes(userId);
                  return (
                    <Pressable key={reaction.emoji} accessibilityRole="button" accessibilityLabel={`${reaction.emoji} ${reaction.userIds.length}${mine ? ', retirer ma réaction' : ''}`} disabled={!canPost} onPress={() => onReact(post.id, reaction.emoji)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: mine ? palette.blue : palette.line, backgroundColor: mine ? palette.blueSoft : palette.white }}>
                      <Text style={{ fontSize: 14 }}>{reaction.emoji}</Text>
                      <Text style={{ color: mine ? palette.blue : palette.muted, fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{reaction.userIds.length}</Text>
                    </Pressable>
                  );
                })}
                {pickerFor === post.id ? reactionEmojis.filter((emoji) => !reactions.some((item) => item.emoji === emoji)).map((emoji) => (
                  <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Réagir avec ${emoji}`} onPress={() => { onReact(post.id, emoji); setPickerFor(null); }} style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99, backgroundColor: palette.sand }}>
                    <Text style={{ fontSize: 15 }}>{emoji}</Text>
                  </Pressable>
                )) : null}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Retirer mon j’aime' : 'J’aime'} disabled={!canPost} onPress={() => onLike(post.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: liked ? palette.peach : palette.sand }}>
                <Text style={{ color: liked ? palette.coral : palette.muted, fontSize: 13, fontWeight: '900' }}>{liked ? '♥' : '♡'} {post.likedBy.length}</Text>
              </Pressable>
              {canPost ? (
                <Pressable accessibilityRole="button" accessibilityLabel={pickerFor === post.id ? 'Fermer les réactions' : 'Ajouter une réaction'} onPress={() => setPickerFor(pickerFor === post.id ? null : post.id)} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 99, backgroundColor: pickerFor === post.id ? palette.ink : palette.sand }}>
                  <Text style={{ color: pickerFor === post.id ? palette.white : palette.muted, fontSize: 13, fontWeight: '900' }}>{pickerFor === post.id ? '✕' : '☺＋'}</Text>
                </Pressable>
              ) : null}
              <Link href={{ pathname: '/post/[id]', params: { id: post.id, groupId: group.id } } as unknown as Href} asChild>
                <Pressable accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: palette.blueSoft }}>
                  <Text style={{ color: palette.blue, fontSize: 13, fontWeight: '900' }}>💬 {post.comments.length ? `${post.comments.length} commentaire${post.comments.length === 1 ? '' : 's'}` : 'Commenter'}</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        );
      })}

      {hasOlder ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Pressable accessibilityRole="button" disabled={isLoadingOlder} onPress={() => void loadOlder()} style={{ paddingHorizontal: 18, paddingVertical: 11, borderRadius: 99, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, opacity: isLoadingOlder ? 0.6 : 1 }}>
            <Text style={{ color: palette.ink, fontWeight: '900' }}>{isLoadingOlder ? 'Chargement…' : '↓ Voir les messages plus anciens'}</Text>
          </Pressable>
          {olderError ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{olderError}</Text> : null}
        </View>
      ) : null}

      {!posts.length ? (
        <View style={{ padding: 28, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 36 }}>{current.id ? current.emoji : '👋🏾'}</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>{current.id ? `Rien encore dans ${current.name}` : 'Lance la première discussion'}</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>{current.staffOnly ? 'Les annonces de l’équipe apparaîtront ici.' : 'Présente-toi, raconte ton projet ou pose ta première question.'}</Text>
        </View>
      ) : null}
    </View>
  );
}

function ChannelBar({ channels, current, counts, unread, canManage, onChannel, onCreate }: { channels: CommunityChannel[]; current: CommunityChannel; counts: Map<string | null, number>; unread: Map<string, number>; canManage: boolean; onChannel: (id: string | null) => void; onCreate: Props['onCreateChannel'] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('#');
  const [staffOnly, setStaffOnly] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = name.trim().length >= 2 && name.trim().length <= 32;

  async function create() {
    setIsSaving(true); setError(null);
    try { await onCreate({ name: name.trim(), emoji, staffOnly }); setName(''); setEmoji('#'); setStaffOnly(false); setIsOpen(false); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Création impossible.'); }
    finally { setIsSaving(false); }
  }

  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {channels.map((item) => {
          const selected = item.id === current.id;
          const count = counts.get(item.id) ?? 0;
          const fresh = selected ? 0 : unread.get(item.id ?? 'general') ?? 0;
          return (
            <Pressable key={item.id ?? 'general'} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`Salon ${item.name}, ${count} message${count === 1 ? '' : 's'}${fresh ? `, ${fresh} non lu${fresh === 1 ? '' : 's'}` : ''}`} onPress={() => onChannel(item.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 14, backgroundColor: selected ? palette.plum : palette.white, borderWidth: 1, borderColor: selected ? palette.plum : palette.line }}>
              <Text style={{ color: selected ? palette.lilac : palette.muted, fontWeight: '900' }}>{item.emoji}</Text>
              <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '800' }}>{item.name}</Text>
              {fresh ? (
                <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: palette.live, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: palette.white, fontSize: 11, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{fresh}</Text>
                </View>
              ) : count ? <Text style={{ color: selected ? palette.lilac : palette.muted, fontSize: 11, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{count}</Text> : null}
            </Pressable>
          );
        })}
        {canManage ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Créer un salon" onPress={() => setIsOpen(!isOpen)} style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.plum }}>
            <Text style={{ color: palette.plum, fontWeight: '900' }}>{isOpen ? '✕ Fermer' : '＋ Salon'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {isOpen ? (
        <View style={{ padding: 16, gap: 12, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>Nouveau salon</Text>
          <TextInput accessibilityLabel="Nom du salon" value={name} onChangeText={setName} maxLength={32} placeholder="ex. présentations, questions, victoires" placeholderTextColor="#8A958F" style={{ minHeight: 46, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: palette.line, color: palette.ink, fontSize: 15 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {channelEmojis.map((item) => (
              <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: emoji === item }} accessibilityLabel={`Icône ${item}`} onPress={() => setEmoji(item)} style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji === item ? palette.plum : palette.sand }}>
                <Text style={{ color: emoji === item ? palette.white : palette.ink, fontSize: 17, fontWeight: '900' }}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: staffOnly }} onPress={() => setStaffOnly(!staffOnly)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: staffOnly ? palette.plum : palette.line, backgroundColor: staffOnly ? palette.plum : palette.white, alignItems: 'center', justifyContent: 'center' }}>
              {staffOnly ? <Text style={{ color: palette.white, fontSize: 13, fontWeight: '900' }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.ink, fontWeight: '800' }}>Salon d’annonces</Text>
              <Text style={{ color: palette.muted, fontSize: 12 }}>Seule l’équipe publie ; les membres lisent et réagissent.</Text>
            </View>
          </Pressable>
          {error ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={!valid || isSaving} onPress={() => void create()} style={{ minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: valid ? palette.plum : '#C8CECA' }}>
            <Text style={{ color: palette.white, fontWeight: '900' }}>{isSaving ? 'Création…' : 'Créer le salon'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function MenuAction({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: danger ? palette.peach : palette.sand }}>
      <Text style={{ color: danger ? palette.danger : palette.ink, fontSize: 13, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}
