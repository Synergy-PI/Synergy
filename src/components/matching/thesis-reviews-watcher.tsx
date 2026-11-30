'use client';

import { startTransition, useActionState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { requestThesisReviews } from '@/actions/matching';
import { initialActionState } from '@/lib/action-state';
import { Alert } from '@/components/ui/alert';

const REFRESH_INTERVAL_MS = 3_000;
/** Depois disso a tela para de se atualizar sozinha (a fila continua no servidor). */
const MAX_WATCH_MS = 4 * 60_000;

/**
 * Pede, uma vez por abertura da tela, a comparação de teses dos melhores candidatos e atualiza a
 * lista enquanto alguma comparação estiver na fila.
 */
export function ThesisReviewsWatcher({ waiting }: { waiting: boolean }) {
  const router = useRouter();
  const [state, action] = useActionState(requestThesisReviews, initialActionState);
  const requested = useRef(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    startTransition(() => action());
  }, [action]);

  useEffect(() => {
    if (!waiting) return;
    startedAt.current ??= Date.now();
    const interval = setInterval(() => {
      if (Date.now() - (startedAt.current ?? 0) > MAX_WATCH_MS) {
        clearInterval(interval);
        return;
      }
      router.refresh();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [waiting, router]);

  return state.status === 'error' && state.message ? (
    <Alert variant="error">{state.message}</Alert>
  ) : null;
}
