import type { AiTask, AiTone } from '@/types/ai';
import { apiEnabled, apiRequest } from '@/utils/api-client';

export const aiApi = {
  enabled: apiEnabled,
  generate(input: { task: AiTask; tone: AiTone; brief: string }) {
    return apiRequest<{ result: string; truncated: boolean }>('/v1/ai/generate', { method: 'POST', body: JSON.stringify(input), timeoutMs: 100_000 });
  },
};
