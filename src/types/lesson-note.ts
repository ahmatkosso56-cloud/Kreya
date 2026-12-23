export type LessonNote = {
  id: string;
  lessonId: string;
  content: string;
  /** Moment de la vidéo, en secondes, quand la note a été prise pendant la lecture. */
  positionSeconds: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CourseNotesGroup = { lessonId: string; lessonTitle: string; moduleTitle: string; notes: LessonNote[] };
export type CourseNotes = { courseId: string; courseTitle: string; total: number; lessons: CourseNotesGroup[] };
