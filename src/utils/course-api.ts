import type { Course, CourseCertificate, CourseLesson, CourseModule, CourseOutline } from '@/types/course';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export type CourseDetailsInput = { title: string; description: string; price: number; learningOutcomes?: string[]; requirements?: string[] };

export const courseApi = {
  enabled: apiEnabled,
  async list(scope: 'teaching' | 'learning') { return (await request<{ courses: Course[] }>(`/v1/courses?scope=${scope}`)).courses; },
  async create(input: { title: string; description: string; price: number }) { return (await request<{ course: Course }>('/v1/courses', { method: 'POST', body: JSON.stringify(input) })).course; },
  async addModule(courseId: string, title: string) { return (await request<{ module: CourseModule }>(`/v1/courses/${courseId}/modules`, { method: 'POST', body: JSON.stringify({ title }) })).module; },
  async addLesson(courseId: string, moduleId: string, lesson: Omit<CourseLesson, 'id'>) { return (await request<{ lesson: CourseLesson }>(`/v1/courses/${courseId}/modules/${moduleId}/lessons`, { method: 'POST', body: JSON.stringify(lesson) })).lesson; },
  async updateDetails(courseId: string, input: CourseDetailsInput) { return (await request<{ course: Course }>(`/v1/courses/${courseId}`, { method: 'PUT', body: JSON.stringify(input) })).course; },
  removeModule(courseId: string, moduleId: string) { return request<void>(`/v1/courses/${courseId}/modules/${moduleId}`, { method: 'DELETE' }); },
  removeLesson(courseId: string, moduleId: string, lessonId: string) { return request<void>(`/v1/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, { method: 'DELETE' }); },
  updateStatus(courseId: string, status: Course['status']) { return request<{ success: true }>(`/v1/courses/${courseId}`, { method: 'PUT', body: JSON.stringify({ status }) }); },
  remove(courseId: string) { return request<void>(`/v1/courses/${courseId}`, { method: 'DELETE' }); },
  getLesson(lessonId: string) {
    return request<{ courseId: string; lesson: CourseLesson }>(`/v1/course-lesson?id=${encodeURIComponent(lessonId)}`);
  },
  /** Leçons terminées (de la plus ancienne à la plus récente) et dates d’activité des 60 derniers jours. */
  async getProgress() { return request<{ completedLessonIds: string[]; activity?: string[] }>('/v1/course-progress'); },
  setProgress(lessonId: string, completed: boolean) { return request<{ success: true; certificate: CourseCertificate | null }>('/v1/course-progress', { method: 'POST', body: JSON.stringify({ lessonId, completed }) }); },
  setLessonPreview(courseId: string, moduleId: string, lessonId: string, isPreview: boolean) {
    return request<{ success: true }>(`/v1/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, { method: 'PATCH', body: JSON.stringify({ isPreview }) });
  },
  async getOutline(courseId: string) { return (await request<{ outline: CourseOutline }>(`/v1/course-outline?id=${encodeURIComponent(courseId)}`)).outline; },
  getPreviewLesson(lessonId: string) {
    return request<{ courseId: string; lesson: CourseLesson }>(`/v1/course-lesson-preview?id=${encodeURIComponent(lessonId)}`);
  },
  async claimCertificate(courseId: string) { return (await request<{ certificate: CourseCertificate }>('/v1/certificates', { method: 'POST', body: JSON.stringify({ courseId }) })).certificate; },
  async listCertificates() { return (await request<{ certificates: CourseCertificate[] }>('/v1/certificates')).certificates; },
  async getCertificate(id: string) { return (await request<{ certificate: CourseCertificate }>(`/v1/certificates/${encodeURIComponent(id)}`)).certificate; },
};
