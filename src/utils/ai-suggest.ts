import type { AiTask, AiTone } from '@/types/ai';
import { aiApi } from '@/utils/ai-api';
import { generateAiContent } from '@/utils/ai-generator';
import { ApiNetworkError, ApiRequestError } from '@/utils/api-client';

/**
 * Texte proposé par l’assistant IA ; si l’IA est injoignable, un modèle intégré (`fallback: true`).
 * Les autres erreurs (limite atteinte, refus) sont renvoyées à l’appelant.
 * `topic` sert au modèle intégré, qui attend un sujet court plutôt que tout le brief.
 */
export async function suggestText(task: AiTask, brief: string, { tone = 'warm', topic = brief }: { tone?: AiTone; topic?: string } = {}) {
  if (!aiApi.enabled) return { text: generateAiContent(task, topic, tone), fallback: true };
  try {
    const { result } = await aiApi.generate({ task, tone, brief });
    return { text: result, fallback: false };
  } catch (caught) {
    if (caught instanceof ApiNetworkError || (caught instanceof ApiRequestError && caught.code === 'AI_UNAVAILABLE')) {
      return { text: generateAiContent(task, topic, tone), fallback: true };
    }
    throw caught;
  }
}
