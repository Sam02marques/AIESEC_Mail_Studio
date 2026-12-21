import { AlertTriangle, Send, X } from 'lucide-react';

interface ConfirmDispatchModalProps {
  open: boolean;
  mode: 'test' | 'batch';
  senderEmail: string;
  recipientCount: number;
  batchLabel?: string;
  testTargetEmail?: string;
  estimatedMinutes?: number;
  subject: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDispatchModal({
  open,
  mode,
  senderEmail,
  recipientCount,
  batchLabel,
  testTargetEmail,
  estimatedMinutes,
  subject,
  onConfirm,
  onCancel,
}: ConfirmDispatchModalProps) {
  if (!open) return null;

  const isTest = mode === 'test';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dispatch-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
            <h2
              id="confirm-dispatch-title"
              className="text-base font-semibold text-slate-900"
            >
              {isTest
                ? 'Confirmar envio de e-mail teste'
                : `Confirmar disparo da ${batchLabel}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 text-sm text-slate-700">
          {isTest ? (
            <p>
              Você está prestes a enviar <strong>1 e-mail de teste</strong> através
              da sua conta Gmail para{' '}
              <span className="font-mono text-slate-900">{testTargetEmail}</span>.
            </p>
          ) : (
            <p>
              Você está prestes a iniciar o envio individualizado (1-a-1, sem cópia
              oculta) de{' '}
              <strong className="tabular-nums text-slate-900">
                {recipientCount} e-mail{recipientCount === 1 ? '' : 's'}
              </strong>{' '}
              na <strong>{batchLabel}</strong>.
            </p>
          )}

          <dl className="grid grid-cols-1 gap-2.5 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Remetente Gmail</dt>
              <dd className="font-mono font-medium text-slate-900 truncate">
                {senderEmail}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Assunto</dt>
              <dd className="font-medium text-slate-900 truncate max-w-[280px]">
                {subject}
              </dd>
            </div>
            {!isTest && estimatedMinutes !== undefined && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Tempo estimado com pausa segura</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  ~{estimatedMinutes} min
                </dd>
              </div>
            )}
          </dl>

          <p className="text-xs text-slate-500 leading-relaxed">
            Cada destinatário receberá uma mensagem separada com seu próprio nome e
            a arte incorporada no corpo do e-mail. Você poderá pausar ou interromper
            o disparo a qualquer momento.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>
              {isTest
                ? 'Confirmar e enviar teste'
                : `Confirmar e disparar ${recipientCount}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
