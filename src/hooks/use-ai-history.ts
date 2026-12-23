import { useCallback } from 'react';

import { useStoredState } from '@/hooks/use-stored-state';
import { useSession } from '@/providers/session-provider';
import { AiGeneration, AiTask, AiTone } from '@/types/ai';

const EMPTY_HISTORY: AiGeneration[] = [];

export function useAiHistory() {
  const { user } = useSession();
  const [history, setHistory] = useStoredState(`kreya.ai-history.${user?.id ?? 'guest'}`, EMPTY_HISTORY);

  const saveGeneration = useCallback(
    (task: AiTask, tone: AiTone, brief: string, result: string) => {
      const item: AiGeneration = { id: `ai-${Date.now()}`, task, tone, brief, result, createdAt: new Date().toISOString() };
      setHistory([item, ...history].slice(0, 20));
      return item;
    },
    [history, setHistory],
  );

  const clearHistory = useCallback(() => setHistory([]), [setHistory]);
  return { history, saveGeneration, clearHistory };
}
