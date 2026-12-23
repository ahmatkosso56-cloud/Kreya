export type CourseLesson = {
  id: string;
  title: string;
  description: string;
  videoUri: string;
  videoName: string;
  /** Les vidéos privées ont une adresse vide dans les listes ; ce champ indique leur présence. */
  hasVideo?: boolean;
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
  modules: CourseModule[];
  createdAt: string;
  updatedAt: string;
};
