import { useRemoteLoad } from '@/hooks/use-remote-load';
import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import type { Course, CourseLesson } from '@/types/course';
import { courseApi, type CourseDetailsInput } from '@/utils/course-api';

const EMPTY_COURSES: Course[] = [];

/** `teaching` : formations que je crée. `learning` : formations auxquelles je suis inscrit. */
export function useCourses(scope: 'teaching' | 'learning') {
  const { user } = useSession();
  const key = `kreya.courses.${scope}.${user?.id ?? 'guest'}`;
  const [courses, setCourses] = useStoredState(key, EMPTY_COURSES);
  const remoteEnabled = courseApi.enabled && Boolean(user);
  const { isLoading, error, reload } = useRemoteLoad(remoteEnabled ? key : null, () => courseApi.list(scope), setCourses);

  const patchCourse = (courseId: string, update: (course: Course) => Course) =>
    setCourses((current) => current.map((course) => course.id === courseId ? { ...update(course), updatedAt: new Date().toISOString() } : course));

  async function createCourse(title: string, description: string, price: number) {
    const now = new Date().toISOString();
    const course: Course = remoteEnabled
      ? await courseApi.create({ title, description, price })
      : { id: `course-${Date.now()}`, title, description, price, currency: 'XOF', status: 'draft', modules: [], createdAt: now, updatedAt: now };
    setCourses((current) => [course, ...current]);
    return course;
  }

  async function updateDetails(courseId: string, input: CourseDetailsInput) {
    if (remoteEnabled) await courseApi.updateDetails(courseId, input);
    patchCourse(courseId, (course) => ({ ...course, ...input }));
  }

  async function addModule(courseId: string, title: string) {
    const module = remoteEnabled ? await courseApi.addModule(courseId, title) : { id: `module-${Date.now()}`, title, lessons: [] };
    patchCourse(courseId, (course) => ({ ...course, modules: [...course.modules, module] }));
  }

  async function addLesson(courseId: string, moduleId: string, lesson: Omit<CourseLesson, 'id'>) {
    const created = remoteEnabled ? await courseApi.addLesson(courseId, moduleId, lesson) : { ...lesson, id: `lesson-${Date.now()}` };
    patchCourse(courseId, (course) => ({
      ...course,
      modules: course.modules.map((module) => module.id === moduleId ? { ...module, lessons: [...module.lessons, created] } : module),
    }));
  }

  async function removeModule(courseId: string, moduleId: string) {
    if (remoteEnabled) await courseApi.removeModule(courseId, moduleId);
    patchCourse(courseId, (course) => ({ ...course, modules: course.modules.filter((module) => module.id !== moduleId) }));
  }

  async function removeLesson(courseId: string, moduleId: string, lessonId: string) {
    if (remoteEnabled) await courseApi.removeLesson(courseId, moduleId, lessonId);
    patchCourse(courseId, (course) => ({
      ...course,
      modules: course.modules.map((module) => module.id === moduleId ? { ...module, lessons: module.lessons.filter((lesson) => lesson.id !== lessonId) } : module),
    }));
  }

  async function setLessonPreview(courseId: string, moduleId: string, lessonId: string, isPreview: boolean) {
    if (remoteEnabled) await courseApi.setLessonPreview(courseId, moduleId, lessonId, isPreview);
    patchCourse(courseId, (course) => ({
      ...course,
      modules: course.modules.map((module) => module.id === moduleId ? { ...module, lessons: module.lessons.map((lesson) => lesson.id === lessonId ? { ...lesson, isPreview } : lesson) } : module),
    }));
  }

  async function togglePublished(courseId: string) {
    const course = courses.find((item) => item.id === courseId);
    if (!course) return;
    const status = course.status === 'published' ? 'draft' : 'published';
    if (remoteEnabled) await courseApi.updateStatus(courseId, status);
    patchCourse(courseId, (current) => ({ ...current, status }));
  }

  async function removeCourse(courseId: string) {
    if (remoteEnabled) await courseApi.remove(courseId);
    setCourses((current) => current.filter((course) => course.id !== courseId));
  }

  return { courses, isLoading, error, reload, createCourse, updateDetails, addModule, addLesson, removeModule, removeLesson, setLessonPreview, togglePublished, removeCourse };
}
