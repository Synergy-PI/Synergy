'use client';

import { useActionState, useState } from 'react';
import { createForumPost } from '@/actions/forum';
import { initialActionState } from '@/lib/action-state';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { FormMessage } from '@/components/ui/form-message';
import { SubmitButton } from '@/components/ui/submit-button';

// Mesmos limites de `forumPostSchema` (src/lib/validations/forum.ts).
const TITLE_MIN = 3;
const TITLE_MAX = 120;
const CONTENT_MIN = 10;
const CONTENT_MAX = 5000;

/** Campo de nova publicação fixo no topo do feed, no estilo de uma rede social. */
export function NewPostForm({ userName }: { userName: string }) {
  const [state, action] = useActionState(createForumPost, initialActionState);
  const [title, setTitle] = useState(state.values?.title ?? '');
  const [content, setContent] = useState(state.values?.content ?? '');

  const canSubmit = title.trim().length >= TITLE_MIN && content.trim().length >= CONTENT_MIN;
  const remaining = CONTENT_MAX - content.length;

  return (
    <Card className="transition-colors focus-within:border-brand-300 focus-within:ring-2 focus-within:ring-brand-500/10">
      <form
        data-testid="new-post-form"
        action={action}
        className="flex gap-3 p-4 sm:gap-4 sm:p-5"
        noValidate
      >
        <span className="hidden sm:block">
          <Avatar name={userName} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-2 empty:hidden">
            <FormMessage state={state} />
          </div>

          <label htmlFor="title" className="sr-only">
            Título
          </label>
          <input
            data-testid="new-post-title"
            id="title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={TITLE_MAX}
            placeholder="Qual é o assunto?"
            aria-invalid={state.fieldErrors?.title ? true : undefined}
            aria-describedby={state.fieldErrors?.title ? 'title-error' : undefined}
            className="w-full bg-transparent text-lg font-semibold text-slate-900 placeholder:font-medium placeholder:text-slate-400 focus:outline-none"
          />
          {state.fieldErrors?.title ? (
            <p id="title-error" className="mt-1 text-xs text-red-600">
              {state.fieldErrors.title}
            </p>
          ) : null}

          <label htmlFor="content" className="sr-only">
            Conteúdo
          </label>
          <textarea
            data-testid="new-post-content"
            id="content"
            name="content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={CONTENT_MAX}
            rows={2}
            placeholder="Compartilhe um aprendizado, tire uma dúvida ou peça ajuda às outras startups."
            aria-invalid={state.fieldErrors?.content ? true : undefined}
            aria-describedby={state.fieldErrors?.content ? 'content-error' : undefined}
            className="mt-1 max-h-80 min-h-12 w-full resize-none bg-transparent text-sm leading-6 text-slate-700 field-sizing-content placeholder:text-slate-400 focus:outline-none"
          />
          {state.fieldErrors?.content ? (
            <p id="content-error" className="mt-1 text-xs text-red-600">
              {state.fieldErrors.content}
            </p>
          ) : null}

          <div className="mt-3 flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
            {remaining <= 500 ? (
              <span
                className={cn('text-xs', remaining <= 100 ? 'text-red-600' : 'text-slate-500')}
                aria-live="polite"
              >
                {remaining} caracteres restantes
              </span>
            ) : null}
            <SubmitButton
              data-testid="new-post-submit"
              pendingText="Publicando..."
              disabled={!canSubmit}
            >
              Publicar
            </SubmitButton>
          </div>
        </div>
      </form>
    </Card>
  );
}
