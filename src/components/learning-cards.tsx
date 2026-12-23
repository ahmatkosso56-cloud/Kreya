import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { palette, softShadow } from '@/constants/kreya-theme';
import type { CourseProgress, learningWeek } from '@/utils/learning';

const openLesson = (item: CourseProgress) => {
  if (item.nextLesson) router.push({ pathname: '/lesson-player', params: { courseId: item.course.id, lessonId: item.nextLesson.id } } as unknown as Href);
  else router.push({ pathname: '/course/[id]', params: { id: item.course.id } } as unknown as Href);
};

export function ProgressBar({ percent, color = palette.coral, track = palette.sand }: { percent: number; color?: string; track?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 8, borderRadius: 99, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(percent, percent ? 4 : 0)}%`, height: '100%', borderRadius: 99, backgroundColor: color }} />
    </View>
  );
}

/** Grande carte « Continuer d’apprendre » : un appui ouvre directement la prochaine leçon. */
export function ContinueLearningCard({ item }: { item: CourseProgress }) {
  const started = item.done > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${started ? 'Reprendre' : 'Commencer'} ${item.course.title}${item.nextLesson ? `, leçon ${item.nextLesson.title}` : ''}`}
      onPress={() => openLesson(item)}
      style={({ pressed }) => ({ padding: 18, gap: 14, borderRadius: 26, overflow: 'hidden', backgroundColor: palette.plum, boxShadow: softShadow, opacity: pressed ? 0.92 : 1 })}
    >
      <View style={{ position: 'absolute', width: 160, height: 160, borderRadius: 80, right: -50, top: -70, backgroundColor: 'rgba(200,191,255,0.18)' }} />
      <Text style={{ color: palette.lilac, fontSize: 12, fontWeight: '900', letterSpacing: 0.4 }}>{started ? 'CONTINUER D’APPRENDRE' : 'TA PROCHAINE FORMATION'}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: palette.yellow, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: palette.plum, fontSize: 20, fontWeight: '900', marginLeft: 3 }}>▶</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text numberOfLines={2} style={{ color: palette.white, fontSize: 18, lineHeight: 23, fontWeight: '900' }}>{item.course.title}</Text>
          <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.78)', fontSize: 13 }}>
            {item.nextLesson ? `${started ? 'Prochaine leçon' : 'Première leçon'} : ${item.nextLesson.title}` : 'Toutes les leçons sont terminées'}
          </Text>
        </View>
      </View>
      <View style={{ gap: 7 }}>
        <ProgressBar percent={item.percent} color={palette.yellow} track="rgba(255,255,255,0.16)" />
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '800' }}>{item.done} / {item.total} leçon{item.total > 1 ? 's' : ''} · {item.percent} %</Text>
      </View>
    </Pressable>
  );
}

/** Semaine d’apprentissage : un rond par jour, la série et les leçons de la semaine. */
export function LearningWeekCard({ data }: { data: ReturnType<typeof learningWeek> }) {
  const message = data.learnedToday
    ? 'Bravo, tu as appris aujourd’hui !'
    : data.streak
      ? 'Termine une leçon aujourd’hui pour garder ta série.'
      : 'Une leçon par jour, même courte, et tu progresses vite.';
  return (
    <View style={{ padding: 16, gap: 14, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ fontSize: 26 }}>{data.streak ? '🔥' : '🌱'}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: palette.ink, fontSize: 16, fontWeight: '900' }}>
            {data.streak ? `${data.streak} jour${data.streak > 1 ? 's' : ''} d’affilée` : 'Ta semaine d’apprentissage'}
          </Text>
          <Text style={{ color: palette.muted, fontSize: 13 }}>{message}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: palette.green, fontSize: 20, fontWeight: '900' }}>{data.lessonsThisWeek}</Text>
          <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '700' }}>cette semaine</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {data.week.map((day, index) => (
          <View key={index} accessibilityLabel={`${day.label} : ${day.active ? 'leçon terminée' : 'pas de leçon'}`} style={{ alignItems: 'center', gap: 5 }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: day.active ? palette.green : day.isFuture ? palette.canvas : palette.sand, borderWidth: day.isToday ? 2 : 0, borderColor: palette.coral }}>
              <Text style={{ color: day.active ? palette.white : palette.muted, fontSize: 13, fontWeight: '900' }}>{day.active ? '✓' : ''}</Text>
            </View>
            <Text style={{ color: day.isToday ? palette.coral : palette.muted, fontSize: 11, fontWeight: '900' }}>{day.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Ligne d’une formation dans « Mes formations ». */
export function LearningCourseRow({ item }: { item: CourseProgress }) {
  const finished = item.total > 0 && item.done === item.total;
  const action = finished ? 'Revoir' : item.done ? 'Reprendre' : 'Commencer';
  return (
    <View style={{ padding: 16, gap: 12, borderRadius: 22, backgroundColor: palette.white, borderWidth: 1, borderColor: finished ? palette.mint : palette.line }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Programme de ${item.course.title}`} onPress={() => router.push({ pathname: '/course/[id]', params: { id: item.course.id } } as unknown as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: finished ? palette.greenSoft : palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: finished ? palette.green : palette.blue, fontSize: 19, fontWeight: '900' }}>{finished ? '✓' : '▶'}</Text>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={2} style={{ color: palette.ink, fontSize: 16, lineHeight: 21, fontWeight: '900' }}>{item.course.title}</Text>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}>
            {item.total ? `${item.done} / ${item.total} leçon${item.total > 1 ? 's' : ''}` : 'Le programme arrive bientôt'}
          </Text>
        </View>
        <Text style={{ color: palette.muted, fontSize: 18 }}>›</Text>
      </Pressable>
      {item.total ? <ProgressBar percent={item.percent} color={finished ? palette.green : palette.coral} /> : null}
      {item.total ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: palette.muted, fontSize: 12 }}>
            {finished ? 'Formation terminée 🎉' : item.nextLesson ? `Ensuite : ${item.nextLesson.title}` : ''}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${action} ${item.course.title}`} onPress={() => openLesson(item)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: finished ? palette.greenSoft : palette.coral, opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ color: finished ? palette.green : palette.white, fontSize: 13, fontWeight: '900' }}>{action}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
