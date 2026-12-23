import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import type { CourseOutline } from '@/types/course';

const heading = { color: palette.ink, fontSize: 19, fontWeight: '800' } as const;

export function LearningOutcomes({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <View style={{ padding: 18, gap: 12, borderRadius: 24, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      <Text selectable style={heading}>Ce que tu vas apprendre</Text>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: 10 }}>
          <Text style={{ color: palette.green, fontWeight: '900' }}>✓</Text>
          <Text selectable style={{ flex: 1, color: palette.ink, lineHeight: 21 }}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export function Requirements({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 9 }}>
      <Text selectable style={heading}>Prérequis</Text>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: 10 }}>
          <Text style={{ color: palette.muted }}>•</Text>
          <Text selectable style={{ flex: 1, color: palette.muted, fontSize: 15, lineHeight: 22 }}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** Programme de la formation, avec les leçons en aperçu gratuit ouvertes à tous. */
export function CourseCurriculum({ courseId, outline }: { courseId: string; outline: CourseOutline }) {
  const [openModules, setOpenModules] = useState<string[]>(outline.modules.slice(0, 1).map((module) => module.id));
  const lessonCount = outline.modules.reduce((total, module) => total + module.lessons.length, 0);
  const previewCount = outline.modules.reduce((total, module) => total + module.lessons.filter((lesson) => lesson.isPreview).length, 0);
  const quizCount = outline.modules.reduce((total, module) => total + module.lessons.filter((lesson) => lesson.quizCount).length, 0);
  if (!outline.modules.length) return null;

  const toggle = (id: string) => setOpenModules((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <View style={{ gap: 10 }}>
      <Text selectable style={heading}>Contenu de la formation</Text>
      <Text selectable style={{ color: palette.muted }}>
        {outline.modules.length} module{outline.modules.length === 1 ? '' : 's'} · {lessonCount} leçon{lessonCount === 1 ? '' : 's'}
        {previewCount ? ` · ${previewCount} en aperçu gratuit` : ''}
        {quizCount ? ` · ${quizCount} quiz` : ''}
      </Text>
      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, overflow: 'hidden' }}>
        {outline.modules.map((module, index) => {
          const isOpen = openModules.includes(module.id);
          return (
            <View key={module.id} style={{ borderTopWidth: index ? 1 : 0, borderTopColor: palette.line }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => toggle(module.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 15, backgroundColor: palette.sand }}>
                <Text style={{ color: palette.green, fontWeight: '900', width: 14 }}>{isOpen ? '−' : '+'}</Text>
                <Text selectable style={{ flex: 1, color: palette.ink, fontWeight: '900' }}>{module.title}</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{module.lessons.length} leçon{module.lessons.length === 1 ? '' : 's'}</Text>
              </Pressable>
              {isOpen ? module.lessons.map((lesson) => (
                <View key={lesson.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, paddingVertical: 12, borderTopWidth: 1, borderTopColor: palette.line }}>
                  <Text style={{ color: lesson.isPreview ? palette.blue : palette.muted }}>{lesson.isPreview ? '▶' : '🔒'}</Text>
                  <Text selectable style={{ flex: 1, color: palette.ink, lineHeight: 20 }}>{lesson.title}</Text>
                  {lesson.quizCount ? <Text style={{ color: palette.plum, fontSize: 11, fontWeight: '900' }}>QUIZ</Text> : null}
                  {lesson.isPreview ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Regarder l’aperçu : ${lesson.title}`} onPress={() => router.push({ pathname: '/lesson-preview', params: { courseId, lessonId: lesson.id } } as unknown as Href)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: palette.blueSoft }}>
                      <Text style={{ color: palette.blue, fontSize: 12, fontWeight: '900' }}>Aperçu</Text>
                    </Pressable>
                  ) : null}
                </View>
              )) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
