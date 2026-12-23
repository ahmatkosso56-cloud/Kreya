import { Link, router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { CreatorOnboardingCard } from '@/components/creator-onboarding';
import { CreatorTrophies } from '@/components/creator-trophies';
import { MessagesHeaderButton } from '@/components/message-button';
import { SectionHeading } from '@/components/section-heading';
import { palette } from '@/constants/kreya-theme';
import { useCreatorProducts } from '@/hooks/use-creator-products';
import { useCreatorAnalytics } from '@/hooks/use-creator-analytics';
import { useCourses } from '@/hooks/use-courses';
import { useCommunities } from '@/hooks/use-communities';
import { useNotifications } from '@/hooks/use-notifications';
import { useWallet } from '@/hooks/use-wallet';
import { formatMoney } from '@/data/payment-countries';
import { useSession } from '@/providers/session-provider';

const actions = [
  { label: 'Créer un produit', icon: '+', href: '/create-product' as const, color: palette.coral },
  { label: 'Mes produits', icon: '▤', href: '/creator-products' as unknown as Href, color: palette.blue },
  { label: 'Programmer un live', icon: '●', href: '/create-live' as unknown as Href, color: palette.live },
  { label: 'Mes lives', icon: '◷', href: '/creator-lives' as unknown as Href, color: palette.plum },
  { label: 'Codes promo', icon: '%', href: '/creator-promo-codes' as unknown as Href, color: palette.green },
  { label: 'Mes clients', icon: '☺', href: '/creator-customers' as unknown as Href, color: palette.coral },
  { label: 'Questions', icon: '?', href: '/creator-questions' as unknown as Href, color: palette.blue },
];

export default function CreatorDashboardScreen() {
  const { user, switchRole } = useSession();
  const { products } = useCreatorProducts();
  const { courses } = useCourses('teaching');
  const { groups } = useCommunities();
  const { unreadCount } = useNotifications();
  const { wallet } = useWallet();
  const { data: analytics, isLoading: analyticsLoading, error: analyticsError, refresh } = useCreatorAnalytics();
  const [refreshKey, setRefreshKey] = useState(0);
  const summary = analytics?.summary;
  const viewChange = summary?.viewsPrevious30d ? Math.round(((summary.views30d - summary.viewsPrevious30d) / summary.viewsPrevious30d) * 100) : summary?.views30d ? 100 : 0;
  const metrics = [
    { label: 'Acquisitions', value: String(summary?.acquisitions30d ?? 0), change: '30 derniers jours', color: palette.greenSoft },
    { label: 'Clients', value: String(summary?.customers ?? 0), change: `${summary?.favorites ?? 0} favoris`, color: palette.blueSoft },
    { label: 'Conversion', value: `${summary?.conversionRate ?? 0}%`, change: `${summary?.views30d ?? 0} vues`, color: palette.peach },
  ];
  const recentActivity = (analytics?.recentActivity ?? []).map((item) => ({ name: item.customerName, item: item.title, price: item.amount > 0 ? `+${formatMoney(item.amount, wallet.currency)}` : item.itemType === 'course' ? 'Inscription' : 'Accès gratuit', initial: item.customerName.charAt(0).toUpperCase() }));
  const maxDailyViews = Math.max(1, ...(analytics?.dailyViews.map((item) => item.count) ?? [0]));
  const todayLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const publishedProducts = products.filter((product) => product.status === 'published').length;

  async function openClientSpace() {
    await switchRole('client');
    router.replace('/client-home');
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl refreshing={analyticsLoading} onRefresh={() => { setRefreshKey((value) => value + 1); void refresh(); }} tintColor={palette.green} />}
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, paddingBottom: 42, gap: 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text selectable style={{ color: palette.muted, fontSize: 14 }}>
            {todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}
          </Text>
          <Text selectable style={{ color: palette.ink, fontSize: 29, fontWeight: '900' }}>
            Bonjour {user?.name} 👋🏾
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
        <MessagesHeaderButton background={palette.greenSoft} color={palette.green} />
        <Link href={'/notifications' as Href} asChild>
          <Pressable
            style={{
              width: 45,
              height: 45,
              borderRadius: 23,
              backgroundColor: palette.peach,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ color: palette.coral, fontSize: 18, fontWeight: '900' }}>◷</Text>
            {unreadCount > 0 ? (
              <View style={{ position: 'absolute', right: -2, top: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.coral }}>
                <Text style={{ color: palette.white, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </Link>
        </View>
      </View>

      {user ? <CreatorOnboardingCard userId={user.id} refreshKey={refreshKey} /> : null}

      <View
        style={{
          backgroundColor: palette.green,
          borderRadius: 28,
          borderCurve: 'continuous',
          padding: 22,
          gap: 18,
          overflow: 'hidden',
        }}>
        <View
          style={{
            position: 'absolute',
            width: 160,
            height: 160,
            borderRadius: 80,
            backgroundColor: palette.mint,
            right: -42,
            top: -54,
            opacity: 0.3,
          }}
        />
        <Text selectable style={{ color: '#D7E9E1', fontSize: 13, fontWeight: '700' }}>
          REVENUS SUR 30 JOURS
        </Text>
        <Text
          selectable
          style={{ color: palette.white, fontSize: 36, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
          {formatMoney(summary?.revenue30d ?? 0, wallet.currency)}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text selectable style={{ color: palette.mint, fontSize: 14, fontWeight: '800' }}>
            {viewChange >= 0 ? '↗' : '↘'} {Math.abs(viewChange)}% de vues vs. période précédente
          </Text>
          <Text selectable style={{ color: palette.white, fontSize: 13, fontWeight: '700' }}>
            {summary?.publishedCount ?? 0} contenu{summary?.publishedCount === 1 ? '' : 's'} publié{summary?.publishedCount === 1 ? '' : 's'}
          </Text>
        </View>
      </View>

      <Link href={'/wallet' as Href} asChild>
        <Pressable style={{ padding: 18, borderRadius: 22, backgroundColor: palette.yellow, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <View style={{ flex: 1, gap: 4 }}><Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>WALLET CRÉATEUR</Text><Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Retirable : {formatMoney(wallet.maxWithdrawable, wallet.currency)}</Text></View><Text style={{ color: palette.green, fontSize: 24 }}>₣</Text>
        </Pressable>
      </Link>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {metrics.map((metric) => (
          <View
            key={metric.label}
            style={{
              width: 142,
              padding: 16,
              gap: 8,
              borderRadius: 22,
              borderCurve: 'continuous',
              backgroundColor: metric.color,
            }}>
            <Text selectable style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}>
              {metric.label}
            </Text>
            <Text
              selectable
              style={{ color: palette.ink, fontSize: 25, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              {metric.value}
            </Text>
            <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '800' }}>
              {metric.change}
            </Text>
          </View>
        ))}
      </ScrollView>

      {analyticsError ? <Text selectable accessibilityRole="alert" style={{ color: palette.danger, fontWeight: '800' }}>{analyticsError}</Text> : null}
      {analyticsLoading && !analytics ? <ActivityIndicator color={palette.green} /> : null}

      <View style={{ padding: 18, gap: 16, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Vues sur 7 jours</Text><Text selectable style={{ color: palette.green, fontWeight: '900' }}>{analytics?.dailyViews.reduce((sum, item) => sum + item.count, 0) ?? 0}</Text></View>
        <View style={{ height: 112, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          {(analytics?.dailyViews ?? []).map((item) => <View key={item.date} style={{ flex: 1, alignItems: 'center', gap: 7 }}><Text style={{ color: palette.muted, fontSize: 10, fontVariant: ['tabular-nums'] }}>{item.count}</Text><View style={{ width: '100%', minHeight: 5, height: Math.max(5, (item.count / maxDailyViews) * 72), borderRadius: 8, backgroundColor: item.count ? palette.coral : palette.line }} /><Text style={{ color: palette.muted, fontSize: 10 }}>{new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow' }).format(new Date(`${item.date}T12:00:00Z`))}</Text></View>)}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}><Insight label="Note moyenne" value={summary?.reviewCount ? `${summary.averageRating.toFixed(1)}/5` : '—'} /><Insight label="Avis" value={String(summary?.reviewCount ?? 0)} /><Insight label="Inscriptions" value={String(summary?.enrollments ?? 0)} /></View>
      </View>

      <View style={{ gap: 12 }}>
        <SectionHeading title="Contenus performants" />
        {(analytics?.topContent ?? []).map((item, index) => <View key={`${item.itemType}-${item.id}`} style={{ padding: 15, borderRadius: 20, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: index === 0 ? palette.yellow : palette.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: palette.green, fontWeight: '900' }}>{index + 1}</Text></View><View style={{ flex: 1, gap: 3 }}><Text selectable numberOfLines={1} style={{ color: palette.ink, fontWeight: '900' }}>{item.title}</Text><Text selectable style={{ color: palette.muted, fontSize: 12 }}>{item.views} vues · {item.acquisitions} acquisition{item.acquisitions === 1 ? '' : 's'}</Text></View><Text style={{ color: palette.coral, fontWeight: '900' }}>{item.rating ? `★ ${item.rating.toFixed(1)}` : '—'}</Text></View>)}
        {!analyticsLoading && !analytics?.topContent.length ? <Text selectable style={{ color: palette.muted }}>Publie un produit ou une formation pour commencer à mesurer ses performances.</Text> : null}
      </View>

      {user ? <CreatorTrophies userId={user.id} refreshKey={refreshKey} /> : null}

      <View style={{ gap: 14 }}>
        <SectionHeading title="Actions rapides" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {actions.map((action) => (
            <Link href={action.href} asChild key={action.label}>
              <Pressable
                style={{
                  flexBasis: '45%',
                  flexGrow: 1,
                  borderRadius: 20,
                  borderCurve: 'continuous',
                  backgroundColor: palette.white,
                  borderWidth: 1,
                  borderColor: palette.line,
                  padding: 14,
                  gap: 16,
                }}>
                <Text style={{ color: action.color, fontSize: 24, fontWeight: '800' }}>{action.icon}</Text>
                <Text selectable style={{ color: palette.ink, fontSize: 13, lineHeight: 17, fontWeight: '800' }}>
                  {action.label}
                </Text>
              </Pressable>
            </Link>
          ))}
        </View>
      </View>

      <Link href={'/ai-assistant' as Href} asChild>
        <Pressable
          style={{
            padding: 20,
            borderRadius: 23,
            borderCurve: 'continuous',
            backgroundColor: '#332D58',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            overflow: 'hidden',
          }}>
          <View style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -28, top: -38, backgroundColor: '#8C7CE6', opacity: 0.3 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text selectable style={{ color: '#C8BFFF', fontSize: 12, fontWeight: '900' }}>KREYA ASSISTANT</Text>
            <Text selectable style={{ color: palette.white, fontSize: 19, fontWeight: '900' }}>Crée ton prochain contenu en quelques secondes</Text>
          </View>
          <Text style={{ color: palette.white, fontSize: 26 }}>✦</Text>
        </Pressable>
      </Link>

      <Link href={'/creator-products' as Href} asChild>
        <Pressable
          style={{
            padding: 18,
            borderRadius: 22,
            borderCurve: 'continuous',
            backgroundColor: palette.blueSoft,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text selectable style={{ color: palette.blue, fontSize: 12, fontWeight: '900' }}>TON CATALOGUE</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>
              {products.length} produit{products.length === 1 ? '' : 's'} · {publishedProducts} publié
              {publishedProducts === 1 ? '' : 's'}
            </Text>
          </View>
          <Text style={{ color: palette.blue, fontSize: 24 }}>→</Text>
        </Pressable>
      </Link>

      <Link href={'/creator-shop' as Href} asChild>
        <Pressable style={{ padding: 18, borderRadius: 22, backgroundColor: palette.yellow, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <View style={{ flex: 1, gap: 5 }}><Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>BOUTIQUE PUBLIQUE</Text><Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>Personnaliser et partager ma page</Text></View><Text style={{ color: palette.green, fontSize: 24 }}>↗</Text>
        </Pressable>
      </Link>

      <Link href={'/creator-courses' as Href} asChild>
        <Pressable
          style={{
            padding: 18,
            borderRadius: 22,
            borderCurve: 'continuous',
            backgroundColor: palette.greenSoft,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text selectable style={{ color: palette.green, fontSize: 12, fontWeight: '900' }}>FORMATIONS</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>
              {courses.length} formation{courses.length === 1 ? '' : 's'} · construire le programme
            </Text>
          </View>
          <Text style={{ color: palette.green, fontSize: 24 }}>▶</Text>
        </Pressable>
      </Link>

      <Link href={'/creator-groups' as Href} asChild>
        <Pressable
          style={{
            padding: 18,
            borderRadius: 22,
            borderCurve: 'continuous',
            backgroundColor: palette.peach,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text selectable style={{ color: palette.coral, fontSize: 12, fontWeight: '900' }}>COMMUNAUTÉ</Text>
            <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>
              {groups.filter((group) => group.ownerId === user?.id).length} groupe{groups.filter((group) => group.ownerId === user?.id).length === 1 ? '' : 's'} créé{groups.filter((group) => group.ownerId === user?.id).length === 1 ? '' : 's'}
            </Text>
          </View>
          <Text style={{ color: palette.coral, fontSize: 24 }}>#</Text>
        </Pressable>
      </Link>

      <View style={{ gap: 14 }}>
        <SectionHeading title="Activité récente" action="Mes ventes" href="/wallet" />
        <View
          style={{
            borderRadius: 24,
            borderCurve: 'continuous',
            backgroundColor: palette.white,
            borderWidth: 1,
            borderColor: palette.line,
            overflow: 'hidden',
          }}>
          {recentActivity.map((sale, index) => (
            <View
              key={index}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 15,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: palette.line,
              }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: palette.sand,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ color: palette.green, fontWeight: '900' }}>{sale.initial}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text selectable style={{ color: palette.ink, fontSize: 14, fontWeight: '800' }}>
                  {sale.name}
                </Text>
                <Text selectable numberOfLines={1} style={{ color: palette.muted, fontSize: 12 }}>
                  {sale.item}
                </Text>
              </View>
              <Text selectable style={{ color: palette.green, fontSize: 13, fontWeight: '900' }}>
                {sale.price}
              </Text>
            </View>
          ))}
          {recentActivity.length === 0 ? <Text selectable style={{ padding: 18, textAlign: 'center', color: palette.muted }}>Aucune acquisition pour le moment.</Text> : null}
        </View>
      </View>

      <Link href={'/profile' as Href} asChild>
        <Pressable style={{ padding: 15, borderRadius: 18, backgroundColor: palette.greenSoft }}>
          <Text selectable style={{ textAlign: 'center', color: palette.green, fontWeight: '800' }}>
            Gérer mon profil et ma session
          </Text>
        </Pressable>
      </Link>

        <Pressable
          onPress={openClientSpace}
          style={{ padding: 15, borderRadius: 18, backgroundColor: palette.sand }}>
          <Text selectable style={{ textAlign: 'center', color: palette.green, fontWeight: '800' }}>
            Revenir à l’espace apprenant
          </Text>
        </Pressable>
    </ScrollView>
  );
}

function Insight({ label, value }: { label: string; value: string }) {
  return <View style={{ flex: 1, padding: 11, gap: 5, borderRadius: 16, backgroundColor: palette.sand }}><Text selectable style={{ color: palette.muted, fontSize: 10, fontWeight: '800' }}>{label}</Text><Text selectable style={{ color: palette.ink, fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{value}</Text></View>;
}
