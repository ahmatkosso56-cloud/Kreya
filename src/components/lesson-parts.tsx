import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, type RefObject } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { palette } from '@/constants/kreya-theme';
import type { CourseLesson } from '@/types/course';

/** Ce que la page de leçon peut demander à la vidéo : où on en est, et y revenir. */
export type LessonVideoController = { currentTime: () => number; seekTo: (seconds: number) => void };

export function LessonVideo({ lesson, onEnd, controllerRef, startAt }: { lesson: CourseLesson; onEnd?: () => void; controllerRef?: RefObject<LessonVideoController | null>; startAt?: number }) {
  // Ouvrir la leçon depuis une note : la vidéo démarre au moment noté dès qu’elle est prête.
  const pendingStart = useRef(startAt && startAt > 0 ? startAt : null);
  const player = useVideoPlayer(lesson.videoUri || null, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.timeUpdateEventInterval = 1;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEventListener(player, 'playToEnd', () => onEnd?.());
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'readyToPlay' || pendingStart.current === null) return;
    player.seekBy(pendingStart.current - player.currentTime);
    pendingStart.current = null;
  });
  useEffect(() => {
    if (!controllerRef || !lesson.videoUri) return;
    controllerRef.current = {
      currentTime: () => player.currentTime,
      seekTo: (seconds) => { player.seekBy(seconds - player.currentTime); player.play(); },
    };
    return () => { controllerRef.current = null; };
  }, [controllerRef, lesson.videoUri, player]);
  if (!lesson.videoUri) return null;
  return (
    <>
      <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        <VideoView player={player} nativeControls allowsPictureInPicture fullscreenOptions={{ enable: true }} contentFit="contain" style={{ width: '100%', aspectRatio: 16 / 9 }} />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => (isPlaying ? player.pause() : player.play())}
        style={{ minHeight: 52, borderRadius: 17, backgroundColor: palette.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: palette.blue, fontWeight: '900' }}>{isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}</Text>
      </Pressable>
    </>
  );
}

export function LessonMessage({ text, isError }: { text: string; isError?: boolean }) {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 24 }}>
      <Text selectable accessibilityRole={isError ? 'alert' : undefined} style={{ color: isError ? palette.danger : palette.ink, fontWeight: isError ? '800' : '400' }}>{text}</Text>
    </ScrollView>
  );
}

export function LessonHeader({ lesson, badge }: { lesson: CourseLesson; badge?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {badge ? <Text style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: palette.yellow, color: palette.green, fontSize: 11, fontWeight: '900' }}>{badge}</Text> : null}
      <Text selectable style={{ color: palette.ink, fontSize: 26, lineHeight: 32, fontWeight: '900' }}>{lesson.title}</Text>
      <Text selectable style={{ color: palette.muted, fontSize: 15, lineHeight: 23 }}>{lesson.description || 'Prends des notes et avance à ton rythme.'}</Text>
    </View>
  );
}

