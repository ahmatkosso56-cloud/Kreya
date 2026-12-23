import type { Course, CourseCertificate, CourseLesson, CourseModule, CourseOutline, CreatorQuestion, LessonAnswer, LessonQuestion, LessonQuestions, LessonQuiz, QuizAttempt, QuizDraftQuestion } from '@/types/course';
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
  async questions(lessonId: string) { return request<LessonQuestions>(`/v1/lessons/${lessonId}/questions`); },
  async ask(lessonId: string, content: string) { return (await request<{ question: LessonQuestion }>(`/v1/lessons/${lessonId}/questions`, { method: 'POST', body: JSON.stringify({ content }) })).question; },
  async answer(lessonId: string, questionId: string, content: string) { return (await request<{ answer: LessonAnswer }>(`/v1/lessons/${lessonId}/questions/${questionId}/answers`, { method: 'POST', body: JSON.stringify({ content }) })).answer; },
  setResolved(lessonId: string, questionId: string, resolved: boolean) { return request<{ resolved: boolean }>(`/v1/lessons/${lessonId}/questions/${questionId}`, { method: 'PATCH', body: JSON.stringify({ resolved }) }); },
  deleteQuestion(lessonId: string, questionId: string) { return request<void>(`/v1/lessons/${lessonId}/questions/${questionId}`, { method: 'DELETE' }); },
  deleteAnswer(lessonId: string, questionId: string, answerId: string) { return request<void>(`/v1/lessons/${lessonId}/questions/${questionId}/answers/${answerId}`, { method: 'DELETE' }); },
  quiz(lessonId: string) { return request<LessonQuiz>(`/v1/lessons/${lessonId}/quiz`); },
  saveQuiz(lessonId: string, questions: QuizDraftQuestion[]) { return request<LessonQuiz>(`/v1/lessons/${lessonId}/quiz`, { method: 'PUT', body: JSON.stringify({ questions }) }); },
  submitQuiz(lessonId: string, answers: number[]) { return request<QuizAttempt>(`/v1/lessons/${lessonId}/quiz/attempts`, { method: 'POST', body: JSON.stringify({ answers }) }); },
  async creatorQuestions() { return (await request<{ questions: CreatorQuestion[] }>('/v1/creator/questions')).questions; },
  async getCertificate(id: string) { return (await request<{ certificate: CourseCertificate }>(`/v1/certificates/${encodeURIComponent(id)}`)).certificate; },
};
