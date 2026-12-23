import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { LevelBadge } from '@/components/community/level-badge';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette, softShadow } from '@/constants/kreya-theme';
import type { CommunityGroup, CommunityPost } from '@/types/community';

const relative = (iso: string, now: number) => {
  const minutes = Math.round((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 24 * 60) return `il y a ${Math.round(minutes / 60)} h`;
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

type Props = {
  group: CommunityGroup;
  userId?: string;
  userName?: string;
  canPost: boolean;
  canModerate: boolean;
  levels: Map<string, number>;
  now: number;
  onPublish: (content: string) => Promise<void>;
  onLike: (postId: string) => void;
  onPin: (post: CommunityPost) => void;
};

export function GroupFeed({ group, userId, userName, canPost, canModerate, levels, now, onPublish, onLike, onPin }: Props) {
  const [content, setContent] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const ready = content.trim().length >= 2;

  async function publish() {
    if (!ready) return;
    setIsPosting(true);
    try { await onPublish(content.trim()); setContent(''); } finally { setIsPosting(false); }
  }

  return (
    <View style={{ gap: 14 }}>
      {canPost ? (
        <View style={{ padding: 14, gap: 10, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, boxShadow: softShadow }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Avatar name={userName ?? 'Moi'} size={38} />
            <TextInput accessibilityLabel="Nouvelle publication" value={content} onChangeText={setContent} placeholder="Partage une idée, une question ou une victoire…" placeholderTextColor="#8A958F" multiline textAlignVertical="top" style={{ flex: 1, minHeight: 64, paddingTop: 8, color: palette.ink, fontSize: 15 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: palette.muted, fontSize: 12 }}>+2 points par publication</Text>
            <Pressable accessibilityRole="button" onPress={() => void publish()} disabled={!ready || isPosting} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 99, backgroundColor: ready ? palette.coral : '#C8CECA' }}>
              <Text style={{ color: palette.white, fontWeight: '900' }}>{isPosting ? 'Envoi…' : 'Publier'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {group.posts.map((post) => {
        const liked = !!userId && post.likedBy.includes(userId);
        const level = levels.get(post.authorId);
        const isAuthorOwner = post.authorId === group.ownerId;
        return (
          <View key={post.id} style={{ padding: 16, gap: 12, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: post.pinned ? palette.yellow : palette.line, boxShadow: softShadow }}>
            {post.pinned ? <Pill label="📌 ÉPINGLÉE" tone="yellow" /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <View>
                <Avatar name={post.authorName} size={42} />
                {level ? <View style={{ position: 'absolute', right: -4, bottom: -4 }}><LevelBadge level={level} /></View> : null}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{post.authorName}</Text>
                  {isAuthorOwner ? <Pill label="ANIMATEUR" tone="green" /> : null}
                </View>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{relative(post.createdAt, now)}</Text>
              </View>
              {canModerate ? (
                <Pressable accessibilityRole="button" accessibilityLabel={post.pinned ? 'Détacher la publication' : 'Épingler la publication'} hitSlop={10} onPress={() => onPin(post)} style={{ padding: 6 }}>
                  <Text style={{ color: post.pinned ? palette.coral : palette.muted, fontSize: 12, fontWeight: '900' }}>{post.pinned ? 'Détacher' : 'Épingler'}</Text>
                </Pressable>
              ) : null}
            </View>
            <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }}>{post.content}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Retirer mon j’aime' : 'J’aime'} onPress={() => onLike(post.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: liked ? palette.peach : palette.sand }}>
                <Text style={{ color: liked ? palette.coral : palette.muted, fontSize: 13, fontWeight: '900' }}>{liked ? '♥' : '♡'} {post.likedBy.length}</Text>
              </Pressable>
              <Link href={{ pathname: '/post/[id]', params: { id: post.id, groupId: group.id } } as unknown as Href} asChild>
                <Pressable accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, backgroundColor: palette.blueSoft }}>
                  <Text style={{ color: palette.blue, fontSize: 13, fontWeight: '900' }}>💬 {post.comments.length ? `${post.comments.length} commentaire${post.comments.length === 1 ? '' : 's'}` : 'Commenter'}</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        );
      })}

      {!group.posts.length ? (
        <View style={{ padding: 28, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 36 }}>👋🏾</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 17, fontWeight: '900' }}>Lance la première discussion</Text>
          <Text selectable style={{ color: palette.muted, textAlign: 'center', lineHeight: 21 }}>Présente-toi, raconte ton projet ou pose ta première question.</Text>
        </View>
      ) : null}
    </View>
  );
}
