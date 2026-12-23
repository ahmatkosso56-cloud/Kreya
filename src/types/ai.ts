export type AiTask = 'title' | 'description' | 'course-plan' | 'marketing';
export type AiTone = 'direct' | 'warm' | 'premium';

export type AiGeneration = {
  id: string;
  task: AiTask;
  tone: AiTone;
  brief: string;
  result: string;
  createdAt: string;
};
