export type CourseLesson = {
  id: string;
  title: string;
  description: string;
  videoUri: string;
  videoName: string;
  /** Les vidéos privées ont une adresse vide dans les listes ; ce champ indique leur présence. */
  hasVideo?: boolean;
  /** Leçon visible sans acheter la formation. */
  isPreview?: boolean;
};

export type CourseModule = {
  id: string;
  title: string;
  lessons: CourseLesson[];
};

export type Course = {
  id: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  status: 'draft' | 'published' | 'archived';
  /** « Ce que tu vas apprendre » : jusqu’à 8 points. */
  learningOutcomes?: string[];
  /** Prérequis : jusqu’à 8 points. */
  requirements?: string[];
  modules: CourseModule[];
  createdAt: string;
  updatedAt: string;
};

/** Programme public d’une formation, visible avant l’achat. */
export type CourseOutline = {
  learningOutcomes: string[];
  requirements: string[];
  modules: { id: string; title: string; lessons: { id: string; title: string; isPreview: boolean; hasVideo: boolean }[] }[];
};

export type CourseCertificate = {
  id: string;
  courseId: string;
  learnerName: string;
  courseTitle: string;
  creatorName: string;
  lessonCount: number;
  issuedAt: string;
};

export type LessonAnswer = {
  id: string;
  authorId: string;
  authorName: string;
  /** Réponse du créateur de la formation : mise en avant. */
  byCreator: boolean;
  content: string;
  createdAt: string;
};

export type LessonQuestion = {
  id: string;
  lessonId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  resolved: boolean;
  answers: LessonAnswer[];
};

export type LessonQuestions = {
  questions: LessonQuestion[];
  /** Vrai pour le créateur de la formation : il peut répondre, résoudre et supprimer. */
  canManage: boolean;
};

/** Question en attente dans la boîte du créateur. */
export type CreatorQuestion = LessonQuestion & { courseId: string; courseTitle: string; lessonTitle: string };
