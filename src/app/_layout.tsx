import { DarkTheme, DefaultTheme, router, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Pressable, Text, useColorScheme, View } from 'react-native';

import { BottomNav, isNavHub } from '@/components/bottom-nav';
import { palette } from '@/constants/kreya-theme';
import { useNotificationObserver } from '@/hooks/use-notification-observer';
import { SessionProvider, useSession } from '@/providers/session-provider';

const HOME_SCREENS = new Set(['index', 'client-home', 'creator-dashboard', 'admin/index']);

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style="dark" />
      <SessionProvider>
        <KreyaStack />
      </SessionProvider>
    </ThemeProvider>
  );
}

function KreyaStack() {
  const { user, isLoading } = useSession();
  useNotificationObserver();

  if (isLoading) {
    return (
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: palette.canvas }}>
        <View
          style={{
            width: 54,
            height: 54,
            borderRadius: 18,
            backgroundColor: palette.coral,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{ color: palette.white, fontSize: 27, fontWeight: '900' }}>K</Text>
        </View>
        <ActivityIndicator color={palette.green} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      <Stack
        screenOptions={({ navigation, route }) => {
          // Écran principal avec la barre du bas : pas de bouton retour, comme un onglet.
          const hub = isNavHub(user?.role, `/${route.name}`);
          return {
          headerBackVisible: hub ? false : undefined,
          // Ouverture directe d’un lien : sans page précédente, on propose l’accueil.
          headerLeft: hub ? () => null : navigation.canGoBack() || HOME_SCREENS.has(route.name) ? undefined : () => <HomeButton />,
          contentStyle: { backgroundColor: palette.canvas },
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: palette.canvas },
          headerTintColor: palette.ink,
          headerTitleStyle: { fontWeight: '700' },
          };
        }}>
        {/* Premier écran : il sert aussi de repli quand un écran protégé n’est plus accessible. */}
        <Stack.Screen name="index" options={{ headerShown: false }} />

        <Stack.Protected guard={!user}>
          <Stack.Screen name="choose-role" options={{ title: 'Ton espace' }} />
          <Stack.Screen name="login" options={{ title: 'Connexion' }} />
          <Stack.Screen name="register" options={{ title: 'Créer mon compte' }} />
          <Stack.Screen name="forgot-password" options={{ title: 'Mot de passe oublié' }} />
        </Stack.Protected>

        {/* Pages ouvertes depuis un lien partagé ou un e-mail : accessibles sans connexion. */}
        <Stack.Screen name="reset-password" options={{ title: 'Nouveau mot de passe' }} />
        <Stack.Screen name="verify-email" options={{ title: 'Vérification de l’e-mail' }} />
        <Stack.Screen name="shop/[slug]" options={{ title: 'Boutique créateur' }} />
        <Stack.Screen name="marketplace" options={{ title: 'Explorer' }} />
        <Stack.Screen name="product/[id]" options={{ title: 'Détail du produit' }} />
        <Stack.Screen name="course-preview/[id]" options={{ title: 'Découvrir la formation' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: 'Informations légales' }} />
        <Stack.Screen name="lesson-preview" options={{ title: 'Aperçu gratuit' }} />
        <Stack.Screen name="certificate/[id]" options={{ title: 'Certificat' }} />
        <Stack.Screen name="lives" options={{ title: 'Lives' }} />
        <Stack.Screen name="live/[id]" options={{ title: 'Live' }} />
        <Stack.Screen name="communities" options={{ title: 'Communautés' }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Communauté' }} />
        <Stack.Screen name="post/[id]" options={{ title: 'Discussion' }} />

        <Stack.Protected guard={!!user}>
          <Stack.Protected guard={user?.role === 'client'}>
            <Stack.Screen name="client-home" options={{ title: 'Accueil', headerBackVisible: false }} />
          </Stack.Protected>

          <Stack.Protected guard={user?.role === 'creator'}>
            <Stack.Screen
              name="creator-dashboard"
              options={{ title: 'Tableau de bord', headerBackVisible: false }}
            />
            <Stack.Screen name="creator-products" options={{ title: 'Mes produits' }} />
            <Stack.Screen name="creator-courses" options={{ title: 'Mes formations' }} />
            <Stack.Screen name="creator-groups" options={{ title: 'Mes groupes' }} />
            <Stack.Screen name="creator-shop" options={{ title: 'Ma boutique' }} />
            <Stack.Screen name="creator-promo-codes" options={{ title: 'Codes promo' }} />
            <Stack.Screen name="creator-customers" options={{ title: 'Mes clients' }} />
            <Stack.Screen name="creator-questions" options={{ title: 'Questions' }} />
            <Stack.Screen name="lesson-quiz-editor" options={{ title: 'Quiz' }} />
            <Stack.Screen name="creator-lives" options={{ title: 'Mes lives' }} />
            <Stack.Screen name="create-live" options={{ title: 'Programmer un live', presentation: 'modal' }} />
            <Stack.Screen name="creator-live/[id]" options={{ title: 'Mon live' }} />
            <Stack.Screen name="ai-assistant" options={{ title: 'Assistant IA' }} />
            <Stack.Screen name="wallet" options={{ title: 'Mon wallet' }} />
            <Stack.Screen name="withdrawal" options={{ title: 'Demander un retrait', presentation: 'modal' }} />
            <Stack.Screen name="create-group" options={{ title: 'Nouveau groupe', presentation: 'modal' }} />
            <Stack.Screen name="create-course" options={{ title: 'Nouvelle formation', presentation: 'modal' }} />
            <Stack.Screen name="course-builder/[id]" options={{ title: 'Programme de la formation' }} />
            <Stack.Screen name="add-lesson" options={{ title: 'Ajouter une leçon', presentation: 'modal' }} />
            <Stack.Screen
              name="create-product"
              options={{ title: 'Nouveau produit', presentation: 'modal' }}
            />
            <Stack.Screen
              name="edit-product/[id]"
              options={{ title: 'Modifier le produit', presentation: 'modal' }}
            />
          </Stack.Protected>

          <Stack.Screen name="library" options={{ title: 'Ma bibliothèque' }} />
          <Stack.Screen name="my-courses" options={{ title: 'Mes formations' }} />
          <Stack.Screen name="course/[id]" options={{ title: 'Formation' }} />
          <Stack.Screen name="lesson-player" options={{ title: 'Leçon' }} />
          <Stack.Screen name="certificates" options={{ title: 'Mes certificats' }} />
          <Stack.Screen name="course-notes/[id]" options={{ title: 'Mes notes' }} />
          <Stack.Screen name="my-lives" options={{ title: 'Mes lives' }} />
          <Stack.Screen name="profile" options={{ title: 'Mon profil' }} />
          <Stack.Screen name="report-content" options={{ title: 'Signaler un contenu', presentation: 'modal' }} />
          <Stack.Screen name="blocked-users" options={{ title: 'Utilisateurs bloqués' }} />
          <Stack.Screen name="account-security" options={{ title: 'Sécurité du compte' }} />
          <Stack.Screen name="checkout/[productId]" options={{ title: 'Paiement sécurisé' }} />
          <Stack.Screen name="payment-result" options={{ title: 'Confirmation', headerBackVisible: false }} />
          <Stack.Screen name="transactions" options={{ title: 'Mes paiements' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="messages" options={{ title: 'Messages' }} />
          <Stack.Screen name="conversation/[id]" options={{ title: 'Conversation' }} />
          <Stack.Screen name="notification-settings" options={{ title: 'Préférences' }} />
          <Stack.Screen name="schedule-reminder" options={{ title: 'Nouveau rappel', presentation: 'modal' }} />

          <Stack.Protected guard={user?.role === 'admin'}>
            <Stack.Screen name="admin/index" options={{ title: 'Administration' }} />
            <Stack.Screen name="admin/payments" options={{ title: 'Paiements' }} />
            <Stack.Screen name="admin/withdrawals" options={{ title: 'Retraits' }} />
            <Stack.Screen name="admin/commissions" options={{ title: 'Commissions' }} />
            <Stack.Screen name="admin/users" options={{ title: 'Utilisateurs' }} />
            <Stack.Screen name="admin/creators" options={{ title: 'Créateurs' }} />
            <Stack.Screen name="admin/creators/[id]" options={{ title: 'Fiche créateur' }} />
            <Stack.Screen name="admin/products" options={{ title: 'Produits' }} />
            <Stack.Screen name="admin/courses" options={{ title: 'Formations' }} />
            <Stack.Screen name="admin/reports" options={{ title: 'Signalements' }} />
            <Stack.Screen name="admin/audit" options={{ title: 'Journal' }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
      <BottomNav />
    </View>
  );
}

function HomeButton() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Retour à l’accueil" hitSlop={8} onPress={() => router.replace('/')} style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
      <Text style={{ color: palette.coral, fontWeight: '800' }}>‹ Accueil</Text>
    </Pressable>
  );
}
