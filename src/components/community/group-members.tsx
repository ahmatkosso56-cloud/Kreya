import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LevelBadge } from '@/components/community/level-badge';
import { openConversationWith } from '@/components/message-button';
import { Avatar } from '@/components/ui/avatar';
import { Pill } from '@/components/ui/pill';
import { palette } from '@/constants/kreya-theme';
import type { CommunityBan, CommunityMember, MemberRole } from '@/types/community';
import { confirmAction } from '@/utils/confirm';

type Props = {
  members: CommunityMember[] | null;
  userId?: string;
  myRole: MemberRole | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onSetRole: (member: CommunityMember, role: 'moderator' | 'member') => Promise<void>;
  onRemove: (member: CommunityMember, ban: boolean) => Promise<void>;
  /** Bannis, chargés seulement pour l’équipe. */
  bans: CommunityBan[] | null;
  onUnban: (ban: CommunityBan) => Promise<void>;
};

const sections: { role: MemberRole; title: string }[] = [
  { role: 'owner', title: 'Animateur' },
  { role: 'moderator', title: 'Modérateurs' },
  { role: 'member', title: 'Membres' },
];

/** Liste des membres par rôle, comme la colonne de droite d’un serveur Discord. */
export function GroupMembers({ members, userId, myRole, isLoading, error, onRetry, onSetRole, onRemove, bans, onUnban }: Props) {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true); setActionError(null);
    try { await action(); setOpenFor(null); }
    catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Action impossible.'); }
    finally { setBusy(false); }
  }

  const canManage = (member: CommunityMember) => member.userId !== userId && member.role !== 'owner' && (myRole === 'owner' || (myRole === 'moderator' && member.role === 'member'));

  if (!members) {
    return (
      <View style={{ padding: 20, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, alignItems: 'center', gap: 8 }}>
        <Text style={{ color: palette.muted }}>{isLoading ? 'Chargement des membres…' : error ?? 'Membres indisponibles.'}</Text>
        {error ? <Pressable accessibilityRole="button" onPress={onRetry}><Text style={{ color: palette.coral, fontWeight: '900' }}>Réessayer</Text></Pressable> : null}
      </View>
    );
  }

  return (
    <View style={{ padding: 18, gap: 16, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      {actionError ? <Text accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{actionError}</Text> : null}
      {sections.map((section) => {
        const list = members.filter((member) => member.role === section.role);
        if (!list.length) return null;
        return (
          <View key={section.role} style={{ gap: 10 }}>
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>{section.title.toLocaleUpperCase('fr')} — {list.length}</Text>
            {list.map((member) => (
              <View key={member.userId} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View>
                    <Avatar name={member.name} size={40} />
                    <View style={{ position: 'absolute', right: -4, bottom: -4 }}><LevelBadge level={member.level} /></View>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text selectable style={{ color: palette.ink, fontWeight: '900' }}>{member.name}{member.userId === userId ? ' (toi)' : ''}</Text>
                      {member.role === 'owner' ? <Pill label="ANIMATEUR" tone="green" /> : member.role === 'moderator' ? <Pill label="MODÉRATEUR" tone="blue" /> : null}
                    </View>
                    <Text style={{ color: palette.muted, fontSize: 12 }}>{member.totalPoints} point{member.totalPoints === 1 ? '' : 's'} · membre depuis le {new Date(member.joinedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</Text>
                  </View>
                  {myRole && userId && member.userId !== userId ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Écrire à ${member.name}`} hitSlop={8} onPress={() => void openConversationWith({ id: member.userId, name: member.name })}
                      style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.greenSoft }}>
                      <Text style={{ color: palette.green, fontWeight: '900' }}>✉</Text>
                    </Pressable>
                  ) : null}
                  {canManage(member) ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Gérer ${member.name}`} hitSlop={8} onPress={() => setOpenFor(openFor === member.userId ? null : member.userId)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: openFor === member.userId ? palette.ink : palette.sand }}>
                      <Text style={{ color: openFor === member.userId ? palette.white : palette.ink, fontWeight: '900' }}>⋯</Text>
                    </Pressable>
                  ) : null}
                </View>
                {openFor === member.userId ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 52 }}>
                    {myRole === 'owner' ? (
                      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run(() => onSetRole(member, member.role === 'moderator' ? 'member' : 'moderator'))} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.blueSoft }}>
                        <Text style={{ color: palette.blue, fontWeight: '900' }}>{member.role === 'moderator' ? 'Retirer modérateur' : 'Nommer modérateur'}</Text>
                      </Pressable>
                    ) : null}
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmAction({ title: `Retirer ${member.name} ?`, message: 'Cette personne quitte la communauté et peut la rejoindre à nouveau. Ses messages restent visibles.', confirmLabel: 'Retirer', onConfirm: () => void run(() => onRemove(member, false)) })} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.peach }}>
                      <Text style={{ color: palette.danger, fontWeight: '900' }}>Retirer</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => confirmAction({ title: `Bannir ${member.name} ?`, message: 'Cette personne quitte la communauté et ne pourra plus la rejoindre, sauf si l’équipe lève le bannissement.', confirmLabel: 'Bannir', onConfirm: () => void run(() => onRemove(member, true)) })} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.danger }}>
                      <Text style={{ color: palette.white, fontWeight: '900' }}>Bannir</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        );
      })}
      {bans?.length ? (
        <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.line }}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 }}>BANNIS — {bans.length}</Text>
          {bans.map((ban) => (
            <View key={ban.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ opacity: 0.5 }}><Avatar name={ban.name} size={34} /></View>
              <View style={{ flex: 1 }}>
                <Text selectable style={{ color: palette.ink, fontWeight: '800' }}>{ban.name}</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>Banni le {new Date(ban.bannedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Lever le bannissement de ${ban.name}`} disabled={busy} onPress={() => void run(() => onUnban(ban))} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: palette.sand }}>
                <Text style={{ color: palette.ink, fontWeight: '900' }}>Lever</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
