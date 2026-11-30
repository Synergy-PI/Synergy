'use client';

import { useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button, type ButtonSize, type ButtonVariant } from './button';

type ModalProps = {
  /** Texto do botão que abre o modal. */
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  'data-testid'?: string;
};

/**
 * Botão que abre um modal com o `<dialog>` nativo: foco preso no modal, Esc fecha e o fundo escurece.
 * Clicar fora da caixa também fecha.
 */
export function Modal({
  trigger,
  title,
  children,
  triggerVariant = 'outline',
  triggerSize = 'sm',
  'data-testid': dataTestId,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant={triggerVariant}
        size={triggerSize}
        onClick={() => ref.current?.showModal()}
        data-testid={dataTestId}
      >
        {trigger}
      </Button>
      <dialog
        ref={ref}
        aria-label={title}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
        onClick={(event) => {
          if (event.target === event.currentTarget) ref.current?.close();
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Fechar"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
      </dialog>
    </>
  );
}
