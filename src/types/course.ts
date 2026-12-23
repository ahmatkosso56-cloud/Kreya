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
  /** Nombre de questions du quiz de la leçon (0 : pas de quiz). */
  quizCount?: number;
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
  modules: { id: string; title: string; lessons: { id: string; title: string; isPreview: boolean; hasVideo: boolean; quizCount?: number }[] }[];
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

/** Question de quiz. La bonne réponse et l’explication ne sont envoyées qu’au créateur, ou après une réponse. */
export type QuizQuestion = { id: string; prompt: string; options: string[]; correctIndex?: number; explanation?: string };
export type QuizResult = { bestScore: number; lastScore: number; total: number; attempts: number; passed: boolean; lastAt: string };
export type LessonQuiz = { questions: QuizQuestion[]; canManage: boolean; passPercent: number; result: QuizResult | null };
export type QuizCorrection = { questionId: string; chosen: number; correctIndex: number; correct: boolean; explanation: string };
export type QuizAttempt = { score: number; total: number; passed: boolean; corrections: QuizCorrection[]; result: QuizResult; lessonCompleted: boolean; certificate: CourseCertificate | null };
export type QuizDraftQuestion = { prompt: string; options: string[]; correctIndex: number; explanation: string };
