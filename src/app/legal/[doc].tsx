import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { StateMessage } from '@/components/state-message';
import { palette } from '@/constants/kreya-theme';
import { legalDocuments, legalEntity, type LegalDocumentId } from '@/constants/legal';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const document = legalDocuments[doc as LegalDocumentId];
  if (!document) return <StateMessage title="Page introuvable" />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: palette.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 48, gap: 20, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Stack.Screen options={{ title: document.title }} />
      <View style={{ gap: 8 }}>
        <Text selectable style={{ color: palette.ink, fontSize: 26, lineHeight: 32, fontWeight: '900' }}>{document.title}</Text>
        <Text selectable style={{ color: palette.muted, fontSize: 12 }}>Dernière mise à jour : {legalEntity.updatedAt}</Text>
        <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }}>{document.intro}</Text>
      </View>
      {document.sections.map((section) => (
        <View key={section.title} style={{ gap: 8 }}>
          <Text selectable accessibilityRole="header" style={{ color: palette.ink, fontSize: 18, fontWeight: '900' }}>{section.title}</Text>
          {section.paragraphs.map((paragraph) => <Text key={paragraph} selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }}>{paragraph}</Text>)}
        </View>
      ))}
    </ScrollView>
  );
}
