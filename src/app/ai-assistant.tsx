import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import { useAiHistory } from '@/hooks/use-ai-history';
import { AiTask, AiTone } from '@/types/ai';
import { generateAiContent } from '@/utils/ai-generator';

const tasks: { value: AiTask; label: string; icon: string }[] = [
  { value: 'title', label: 'Titres', icon: 'T' },
  { value: 'description', label: 'Description', icon: '✦' },
  { value: 'course-plan', label: 'Plan de cours', icon: '▤' },
  { value: 'marketing', label: 'Post marketing', icon: '↗' },
];

const tones: { value: AiTone; label: string }[] = [
  { value: 'direct', label: 'Direct' },
  { value: 'warm', label: 'Chaleureux' },
  { value: 'premium', label: 'Premium' },
];

function isTask(value: string | undefined): value is AiTask {
  return tasks.some((task) => task.value === value);
}

export default function AiAssistantScreen() {
  const params = useLocalSearchParams<{ task?: string; brief?: string }>();
  const [task, setTask] = useState<AiTask>(isTask(params.task) ? params.task : 'description');
  const [tone, setTone] = useState<AiTone>('warm');
  const [brief, setBrief] = useState(params.brief ?? '');
  const [result, setResult] = useState('');
  const [copied, setCopied] = useState(false);
  const { history, saveGeneration, clearHistory } = useAiHistory();

  function generate() {
    if (brief.trim().length < 3) return;
    const content = generateAiContent(task, brief, tone);
    setResult(content);
    setCopied(false);
    saveGeneration(task, tone, brief.trim(), content);
  }

  async function copyResult() {
    if (!result) return;
    await Clipboard.setStringAsync(result);
    setCopied(true);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: palette.canvas }}
      contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 42 }}>
      <View style={{ padding: 22, borderRadius: 27, backgroundColor: '#332D58', gap: 10, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 150, height: 150, borderRadius: 75, right: -35, top: -45, backgroundColor: '#8C7CE6', opacity: 0.32 }} />
        <Text selectable style={{ color: '#C8BFFF', fontSize: 12, fontWeight: '900' }}>KREYA ASSISTANT · MODE LOCAL</Text>
        <Text selectable style={{ color: palette.white, fontSize: 27, lineHeight: 33, fontWeight: '900' }}>Transforme une idée en contenu prêt à utiliser.</Text>
        <Text selectable style={{ color: '#DDD8F7', lineHeight: 21 }}>Aucune clé API ni donnée envoyée en ligne pour cette première version.</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>
        {tasks.map((item) => {
          const selected = task === item.value;
          return (
            <Pressable key={item.value} onPress={() => setTask(item.value)} style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, backgroundColor: selected ? '#332D58' : palette.white, borderWidth: 1, borderColor: selected ? '#332D58' : palette.line, flexDirection: 'row', gap: 7 }}>
              <Text style={{ color: selected ? palette.white : '#695DA9', fontWeight: '900' }}>{item.icon}</Text>
              <Text style={{ color: selected ? palette.white : palette.ink, fontWeight: '800' }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <TextInput
        accessibilityLabel="Sujet ou idée"
        value={brief}
        onChangeText={setBrief}
        placeholder="Décris ton sujet, ton public et le résultat attendu…"
        placeholderTextColor="#8A958F"
        multiline
        textAlignVertical="top"
        style={{ minHeight: 130, borderRadius: 21, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, color: palette.ink, padding: 16, fontSize: 15, lineHeight: 22 }}
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {tones.map((item) => {
          const selected = tone === item.value;
          return (
            <Pressable key={item.value} onPress={() => setTone(item.value)} style={{ flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? palette.greenSoft : palette.white, borderWidth: 1, borderColor: selected ? palette.mint : palette.line }}>
              <Text style={{ color: selected ? palette.green : palette.muted, fontSize: 12, fontWeight: '900' }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable onPress={generate} disabled={brief.trim().length < 3} style={{ minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: brief.trim().length >= 3 ? '#6657C7' : '#B7B2D3' }}>
        <Text style={{ color: palette.white, fontSize: 16, fontWeight: '900' }}>✦ Générer le contenu</Text>
      </Pressable>

      {result ? (
        <View style={{ padding: 18, borderRadius: 23, backgroundColor: palette.white, borderWidth: 1, borderColor: '#D9D3F6', gap: 14 }}>
          <Text selectable style={{ color: '#6657C7', fontSize: 12, fontWeight: '900' }}>RÉSULTAT</Text>
          <Text selectable style={{ color: palette.ink, fontSize: 15, lineHeight: 23 }}>{result}</Text>
          <Pressable onPress={copyResult} style={{ minHeight: 46, borderRadius: 15, backgroundColor: '#EEEAFB', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#584AB7', fontWeight: '900' }}>{copied ? '✓ Copié' : 'Copier le résultat'}</Text>
          </Pressable>
        </View>
      ) : null}

      {history.length ? (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text selectable style={{ color: palette.ink, fontSize: 19, fontWeight: '900' }}>Historique récent</Text>
            <Pressable onPress={clearHistory}><Text style={{ color: palette.danger, fontSize: 12, fontWeight: '800' }}>Effacer</Text></Pressable>
          </View>
          {history.slice(0, 5).map((item) => (
            <Pressable key={item.id} onPress={() => { setTask(item.task); setTone(item.tone); setBrief(item.brief); setResult(item.result); }} style={{ padding: 15, borderRadius: 19, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, gap: 6 }}>
              <Text selectable numberOfLines={1} style={{ color: palette.ink, fontWeight: '900' }}>{item.brief}</Text>
              <Text selectable numberOfLines={2} style={{ color: palette.muted, fontSize: 12, lineHeight: 18 }}>{item.result}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
