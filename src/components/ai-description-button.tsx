import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { suggestText } from '@/utils/ai-suggest';
import { showMessage } from '@/utils/confirm';

/** Rédige une description de vente à partir du titre (et du brouillon s’il existe). */
export function AiDescriptionButton({ title, draft, kind, onResult }: { title: string; draft: string; kind: 'produit' | 'formation' | 'live'; onResult: (text: string) => void }) {
  const [isWriting, setIsWriting] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function write() {
    if (!title.trim()) {
      showMessage('Ajoute d’abord un titre', 'Le titre aide l’assistant à proposer une description pertinente.');
      return;
    }
    setIsWriting(true);
    setNote(null);
    try {
      const kindLabels = { produit: 'Produit numérique', formation: 'Formation vidéo', live: 'Live en visio (atelier en direct)' };
      const brief = [`${kindLabels[kind]} : ${title.trim()}`, draft.trim() ? `Notes du créateur : ${draft.trim()}` : ''].filter(Boolean).join('\n');
      const { text, fallback } = await suggestText('description', brief, { topic: title.trim() });
      onResult(text);
      setNote(fallback ? 'L’IA est indisponible : voici un modèle à adapter.' : 'Relis et ajuste le texte avant de publier.');
    } catch (caught) {
      setNote(caught instanceof Error ? caught.message : 'Réessaie dans un instant.');
    } finally {
      setIsWriting(false);
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ busy: isWriting }} disabled={isWriting} onPress={() => void write()} style={{ minHeight: 48, borderRadius: 16, backgroundColor: '#EEEAFB', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        {isWriting ? <ActivityIndicator color="#584AB7" /> : null}
        <Text style={{ color: '#584AB7', fontWeight: '900' }}>{isWriting ? 'Rédaction…' : '✦ Rédiger la description avec l’IA'}</Text>
      </Pressable>
      {note ? <Text selectable style={{ color: palette.muted, fontSize: 12, textAlign: 'center' }}>{note}</Text> : null}
    </View>
  );
}
