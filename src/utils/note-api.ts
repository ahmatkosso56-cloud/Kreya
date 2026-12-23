import type { CourseNotes, LessonNote } from '@/types/lesson-note';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export const noteApi = {
  enabled: apiEnabled,
  async list(lessonId: string) { return (await request<{ notes: LessonNote[] }>(`/v1/lessons/${lessonId}/notes`)).notes; },
  async add(lessonId: string, content: string, positionSeconds: number | null) { return (await request<{ note: LessonNote }>(`/v1/lessons/${lessonId}/notes`, { method: 'POST', body: JSON.stringify({ content, positionSeconds }) })).note; },
  async update(noteId: string, content: string) { return (await request<{ note: LessonNote }>(`/v1/notes/${noteId}`, { method: 'PATCH', body: JSON.stringify({ content }) })).note; },
  remove(noteId: string) { return request<{ deleted: boolean }>(`/v1/notes/${noteId}`, { method: 'DELETE' }); },
  forCourse(courseId: string) { return request<CourseNotes>(`/v1/courses/${courseId}/notes`); },
};
