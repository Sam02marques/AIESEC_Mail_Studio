import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type { BatchLeva, ParsedContact } from '../utils/contacts';
import {
  renderEmailHtml,
  renderEmailPlainText,
  type EmailCampaignConfig,
} from '../utils/emailTemplate';
import {
  fetchImageAsInlinePayload,
  GmailApiDisabledError,
  GmailAuthExpiredError,
  GmailRateLimitError,
  sendIndividualGmail,
} from '../lib/gmail';
import { ensureFreshAccessToken } from '../lib/auth';
import { ConfirmDispatchModal } from './ConfirmDispatchModal';

export interface SentRecord {
  sentAt: string;
  messageId: string;
}

export interface FailedRecord {
  error: string;
  failedAt: string;
}

interface BatchDispatcherProps {
  levas: BatchLeva[];
  batchSize: number;
  onBatchSizeChange: (size: number) => void;
  selectedBatchNumber: number;
  onSelectBatchNumber: (batchNumber: number) => void;
  config: EmailCampaignConfig;
  sentEmails: Record<string, SentRecord>;
  failedEmails: Record<string, FailedRecord>;
  onMarkSent: (email: string, messageId: string) => void;
  onMarkFailed: (email: string, error: string) => void;
  onResetBatchProgress: (emails: string[]) => void;
  accessToken: string | null;
  senderEmail: string;
  onRequireAuth: () => void;
  onTokenExpired: () => void;
  onOpenAppsScript?: () => void;
}

type DelayPreset = 'fast' | 'recommended' | 'conservative';

const DELAY_RANGES: Record<DelayPreset, { minMs: number; maxMs: number; label: string }> = {
  fast: { minMs: 1500, maxMs: 3000, label: '1,5s – 3s entre envios' },
  recommended: { minMs: 3000, maxMs: 5500, label: '3s – 5,5s (Recomendado)' },
  conservative: { minMs: 5000, maxMs: 8000, label: '5s – 8s (Conservador)' },
};

export function BatchDispatcher({
  levas,
  batchSize,
  onBatchSizeChange,
  selectedBatchNumber,
  onSelectBatchNumber,
  config,
  sentEmails,
  failedEmails,
  onMarkSent,
  onMarkFailed,
  onResetBatchProgress,
  accessToken,
  senderEmail,
  onRequireAuth,
  onTokenExpired,
  onOpenAppsScript,
}: BatchDispatcherProps) {
  const [delayPreset, setDelayPreset] = useState<DelayPreset>('recommended');
  const [testEmail, setTestEmail] = useState(senderEmail || '');
  const [apiDisabledUrl, setApiDisabledUrl] = useState<string | null>(null);

  useEffect(() => {
    if (senderEmail && !testEmail) {
      setTestEmail(senderEmail);
    }
  }, [senderEmail, testEmail]);
  const [testFeedback, setTestFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    mode: 'test' | 'batch';
  }>({ open: false, mode: 'batch' });

  const [dispatchState, setDispatchState] = useState<
    'idle' | 'running' | 'paused' | 'completed'
  >('idle');
  const [currentTarget, setCurrentTarget] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const pauseRef = useRef(false);
  const stopRef = useRef(false);
  const needsReauthRef = useRef(false);
  const activeRunIdRef = useRef(0);
  const accessTokenRef = useRef(accessToken);

  useEffect(() => {
    accessTokenRef.current = accessToken;
    if (accessToken && needsReauthRef.current && activeRunIdRef.current > 0) {
      needsReauthRef.current = false;
      pauseRef.current = false;
      setDispatchState('running');
      setStatusNotice('Sessão Gmail renovada! Retomando os envios individuais...');
    }
  }, [accessToken]);

  const activeLeva = useMemo(
    () =>
      levas.find((l) => l.batchNumber === selectedBatchNumber) ?? levas[0] ?? null,
    [levas, selectedBatchNumber]
  );

  const pendingInLeva = useMemo(() => {
    if (!activeLeva) return [];
    return activeLeva.contacts.filter((c) => !sentEmails[c.email]);
  }, [activeLeva, sentEmails]);

  const sentCountInLeva = activeLeva
    ? activeLeva.contacts.length - pendingInLeva.length
    : 0;

  const failedCountInLeva = activeLeva
    ? activeLeva.contacts.filter((c) => !sentEmails[c.email] && failedEmails[c.email])
        .length
    : 0;

  const avgDelaySec =
    (DELAY_RANGES[delayPreset].minMs + DELAY_RANGES[delayPreset].maxMs) / 2000;
  const estimatedMinutes = Math.max(
    1,
    Math.ceil((pendingInLeva.length * avgDelaySec) / 60)
  );

  /**
   * Uses a Web Worker timer when available so background tabs are not throttled
   * to 1x/min by Chrome during multi-minute batches.
   */
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
        try {
          const blob = new Blob(
            ['onmessage = e => setTimeout(() => postMessage(0), e.data);'],
            { type: 'application/javascript' }
          );
          const workerUrl = URL.createObjectURL(blob);
          const worker = new Worker(workerUrl);
          const cleanup = () => {
            worker.terminate();
            URL.revokeObjectURL(workerUrl);
          };
          worker.onmessage = () => {
            cleanup();
            resolve();
          };
          worker.onerror = () => {
            cleanup();
            window.setTimeout(resolve, ms);
          };
          worker.postMessage(ms);
          return;
        } catch {
          // Fall back to standard timer
        }
      }
      window.setTimeout(resolve, ms);
    });

  const handleRequestTestSend = async () => {
    setTestFeedback(null);
    const activeToken = await ensureFreshAccessToken();
    if (!activeToken) {
      onRequireAuth();
      return;
    }
    const target = (testEmail || senderEmail).trim();
    if (!target || !target.includes('@')) {
      setTestFeedback({
        type: 'error',
        text: 'Informe um endereço de e-mail válido para o teste.',
      });
      return;
    }
    setConfirmState({ open: true, mode: 'test' });
  };

  const handleRequestBatchSend = async () => {
    setStatusNotice(null);
    const activeToken = await ensureFreshAccessToken();
    if (!activeToken) {
      onRequireAuth();
      return;
    }
    if (!activeLeva || pendingInLeva.length === 0) return;
    setConfirmState({ open: true, mode: 'batch' });
  };

  const executeConfirmedSend = async () => {
    const mode = confirmState.mode;
    setConfirmState({ open: false, mode });

    const activeToken = await ensureFreshAccessToken();
    if (!activeToken) {
      onTokenExpired();
      onRequireAuth();
      return;
    }

    if (mode === 'test') {
      const target = (testEmail || senderEmail).trim();
      setApiDisabledUrl(null);
      const sampleContact: Pick<ParsedContact, 'displayName' | 'firstName'> = {
        displayName: 'Pessoa Teste',
        firstName: 'Pessoa',
      };
      try {
        setCurrentTarget(target);
        const inlineImage = await fetchImageAsInlinePayload(
          config.artworkUrl,
          'blue-november-art'
        );
        const html = renderEmailHtml(
          config,
          sampleContact,
          inlineImage ? `cid:${inlineImage.contentId}` : config.artworkUrl
        );
        const plainText = renderEmailPlainText(config, sampleContact);

        const sendTestWithToken = (token: string) =>
          sendIndividualGmail({
            accessToken: token,
            toEmail: target,
            toName: 'Teste PSEL AIESEC',
            fromEmail: senderEmail,
            subject: `[TESTE] ${config.subject}`,
            plainText,
            html,
            inlineImage,
          });

        let res;
        try {
          res = await sendTestWithToken(activeToken);
        } catch (err: unknown) {
          if (err instanceof GmailAuthExpiredError) {
            onTokenExpired();
          }
          throw err;
        }

        setTestFeedback({
          type: 'success',
          text: `Teste enviado para ${target} (ID Gmail: ${res.id}).`,
        });
      } catch (err: unknown) {
        if (err instanceof GmailApiDisabledError) {
          setApiDisabledUrl(err.activationUrl);
        }
        const message =
          err instanceof Error ? err.message : 'Falha ao enviar e-mail de teste.';
        setTestFeedback({ type: 'error', text: message });
      } finally {
        setCurrentTarget('');
      }
      return;
    }

    // Batch 1-to-1 dispatch
    if (!activeLeva) return;
    const queue = [...pendingInLeva];
    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    pauseRef.current = false;
    stopRef.current = false;
    needsReauthRef.current = false;
    setDispatchState('running');
    setStatusNotice(null);
    setApiDisabledUrl(null);

    let inlineImage;
    try {
      inlineImage = await fetchImageAsInlinePayload(
        config.artworkUrl,
        'blue-november-art'
      );
    } catch (err: unknown) {
      setStatusNotice(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar a arte do e-mail.'
      );
      activeRunIdRef.current = 0;
      setDispatchState('idle');
      return;
    }

    const { minMs, maxMs } = DELAY_RANGES[delayPreset];

    for (let i = 0; i < queue.length; i++) {
      if (stopRef.current || activeRunIdRef.current !== runId) {
        activeRunIdRef.current = 0;
        setDispatchState('idle');
        setCurrentTarget('');
        setStatusNotice(
          'Disparo interrompido pelo operador. Os envios já concluídos permanecem salvos.'
        );
        return;
      }

      while (pauseRef.current || needsReauthRef.current) {
        if (stopRef.current || activeRunIdRef.current !== runId) {
          activeRunIdRef.current = 0;
          setDispatchState('idle');
          setCurrentTarget('');
          setStatusNotice(
            'Disparo interrompido pelo operador. Os envios já concluídos permanecem salvos.'
          );
          return;
        }
        await sleep(350);
      }

      // Proactive token renewal so multi-batch/long sessions do not expire mid-run
      const freshToken = await ensureFreshAccessToken();
      if (!freshToken) {
        needsReauthRef.current = true;
        onTokenExpired();
        setDispatchState('paused');
        setCurrentTarget('');
        setStatusNotice(
          'Sua sessão do Gmail expirou. Clique em "Reconectar Gmail" no topo para renovar o acesso e retomar automaticamente daqui.'
        );
        i--;
        continue;
      }

      const contact = queue[i];
      setCurrentTarget(contact.email);

      const html = renderEmailHtml(
        config,
        contact,
        inlineImage ? `cid:${inlineImage.contentId}` : config.artworkUrl
      );
      const plainText = renderEmailPlainText(config, contact);

      try {
        const res = await sendIndividualGmail({
          accessToken: freshToken,
          toEmail: contact.email,
          toName: contact.displayName || undefined,
          fromEmail: senderEmail,
          subject: config.subject,
          plainText,
          html,
          inlineImage,
        });
        onMarkSent(contact.email, res.id);
      } catch (err: unknown) {
        if (err instanceof GmailApiDisabledError) {
          setApiDisabledUrl(err.activationUrl);
          activeRunIdRef.current = 0;
          setDispatchState('idle');
          setStatusNotice(err.message);
          setCurrentTarget('');
          return;
        }
        if (err instanceof GmailAuthExpiredError) {
          needsReauthRef.current = true;
          onTokenExpired();
          setDispatchState('paused');
          setCurrentTarget('');
          setStatusNotice(
            'A sessão do Gmail expirou durante a leva. Clique em "Reconectar Gmail" no topo e os envios continuarão do mesmo ponto sem duplicar.'
          );
          i--;
          continue;
        }
        if (err instanceof GmailRateLimitError) {
          onMarkFailed(contact.email, err.message);
          setStatusNotice(
            'Limite temporário do Gmail atingido. Aguardando 15 segundos antes de continuar...'
          );
          await sleep(15000);
          continue;
        }
        const message =
          err instanceof Error ? err.message : 'Erro desconhecido no envio.';
        onMarkFailed(contact.email, message);
      }

      if (i < queue.length - 1 && !stopRef.current) {
        const jitter = Math.floor(minMs + Math.random() * (maxMs - minMs));
        await sleep(jitter);
      }
    }

    activeRunIdRef.current = 0;
    setCurrentTarget('');
    setDispatchState('completed');
    setStatusNotice(
      `Execução da ${activeLeva.label} finalizada. Confira os status individuais abaixo.`
    );
  };

  const handlePauseToggle = () => {
    if (dispatchState === 'running') {
      pauseRef.current = true;
      setDispatchState('paused');
    } else if (dispatchState === 'paused') {
      if (needsReauthRef.current || !accessTokenRef.current) {
        onRequireAuth();
        return;
      }
      pauseRef.current = false;
      setDispatchState('running');
    }
  };

  const handleStop = () => {
    stopRef.current = true;
    pauseRef.current = false;
    needsReauthRef.current = false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Disparo Individual em Levas (Sem Cópia Oculta)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Envia 1 mensagem exclusiva por contato pela sua conta Google Workspace,
            com intervalo humano entre envios e progresso salvo localmente.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label
            htmlFor="batch-size-select"
            className="text-xs font-semibold text-slate-600 whitespace-nowrap"
          >
            Tamanho da leva:
          </label>
          <select
            id="batch-size-select"
            value={batchSize}
            disabled={dispatchState === 'running' || dispatchState === 'paused'}
            onChange={(e) => onBatchSizeChange(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#037EF3] focus:outline-none"
          >
            <option value={50}>50 por leva</option>
            <option value={100}>100 por leva</option>
            <option value={150}>150 por leva (Recomendado)</option>
            <option value={200}>200 por leva</option>
            <option value={300}>300 por leva</option>
          </select>
        </div>
      </div>

      {/* Auth banner if not signed in or token expired */}
      {!accessToken && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              className="w-5 h-5 text-amber-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs text-amber-950 space-y-0.5">
              <div className="font-semibold">
                {senderEmail
                  ? `Sessão do Gmail expirada para ${senderEmail}`
                  : 'Conecte sua conta Gmail para habilitar os envios individuais'}
              </div>
              <div className="text-amber-800">
                {senderEmail
                  ? 'Por segurança do Google, tokens de envio expiram periodicamente. Clique ao lado para renovar o acesso sem perder o progresso da leva.'
                  : 'Os e-mails sairão diretamente do seu endereço institucional com autenticação oficial do Google (SPF/DKIM intactos).'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {senderEmail ? 'Reconectar Gmail' : 'Conectar Gmail agora'}
          </button>
        </div>
      )}

      {/* Gmail API not enabled yet banner */}
      {apiDisabledUrl && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="w-5 h-5 text-red-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs text-red-950 space-y-1">
              <div className="font-semibold text-sm">
                Ative a Gmail API no Google Cloud Console (passo único)
              </div>
              <p className="text-red-900 leading-relaxed">
                Sua conta Google conectou com sucesso, mas a{' '}
                <strong>Gmail API</strong> ainda não foi habilitada no projeto{' '}
                <code className="font-mono bg-red-100 px-1 py-0.5 rounded">
                  935508189877
                </code>
                . Abra o link abaixo, clique no botão azul{' '}
                <strong>ATIVAR (Enable)</strong>, aguarde 1 a 2 minutos e tente
                enviar o teste novamente.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pl-7">
            <a
              href={apiDisabledUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] transition-colors"
            >
              <span>Abrir e ativar Gmail API</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            {onOpenAppsScript && (
              <button
                type="button"
                onClick={onOpenAppsScript}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Ou enviar agora via Google Apps Script
              </button>
            )}
          </div>
        </div>
      )}

      {/* Levas Selector Grid */}
      {levas.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-600">
          Nenhum contato válido disponível para formar levas. Importe ou corrija a
          planilha na aba Base de Contatos.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Levas list & Test send */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                  Levas disponíveis ({levas.length})
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {levas.reduce((acc, l) => acc + l.contacts.length, 0)} contatos
                </span>
              </div>

              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                {levas.map((leva) => {
                  const sentInBatch = leva.contacts.filter(
                    (c) => sentEmails[c.email]
                  ).length;
                  const isSelected = activeLeva?.batchNumber === leva.batchNumber;
                  const isDone = sentInBatch === leva.contacts.length;

                  return (
                    <button
                      key={leva.batchNumber}
                      type="button"
                      disabled={dispatchState === 'running' || dispatchState === 'paused'}
                      onClick={() => onSelectBatchNumber(leva.batchNumber)}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {leva.label}
                        </span>
                        <span
                          className={`text-[11px] font-mono font-semibold tabular-nums ${
                            isDone ? 'text-emerald-700' : 'text-slate-600'
                          }`}
                        >
                          {sentInBatch}/{leva.contacts.length}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            isDone ? 'bg-emerald-600' : 'bg-[#037EF3]'
                          }`}
                          style={{
                            width: `${
                              leva.contacts.length > 0
                                ? Math.round((sentInBatch / leva.contacts.length) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Test send card */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h2 className="text-xs font-semibold text-slate-900">
                Testar antes de disparar
              </h2>
              <p className="text-xs text-slate-500">
                Envie 1 e-mail de prévia para você conferir a arte 380px, a
                formatação e o link do formulário no Gmail real.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder={senderEmail || 'seuemail@aiesec.org.br'}
                  aria-label="E-mail para envio de teste"
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-[#037EF3] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleRequestTestSend}
                  disabled={dispatchState === 'running'}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Enviar teste
                </button>
              </div>
              {testFeedback && (
                <p
                  className={`text-xs ${
                    testFeedback.type === 'success'
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {testFeedback.text}
                </p>
              )}
            </div>
          </div>

          {/* Right column: Active Leva Execution Panel */}
          {activeLeva && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{activeLeva.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {sentCountInLeva} enviados / {pendingInLeva.length} pendentes
                    </span>
                    {failedCountInLeva > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-red-700 font-medium tabular-nums">
                          {failedCountInLeva} com erro
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    Controle da {activeLeva.label}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Intervalo de segurança entre envios"
                    value={delayPreset}
                    disabled={dispatchState === 'running'}
                    onChange={(e) => setDelayPreset(e.target.value as DelayPreset)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#037EF3] focus:outline-none"
                  >
                    {Object.entries(DELAY_RANGES).map(([key, item]) => (
                      <option key={key} value={key}>
                        {item.label}
                      </option>
                    ))}
                  </select>

                  {dispatchState === 'running' || dispatchState === 'paused' ? (
                    <>
                      <button
                        type="button"
                        onClick={handlePauseToggle}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200 cursor-pointer whitespace-nowrap"
                      >
                        {dispatchState === 'running' ? (
                          <>
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Retomar</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleStop}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Interromper</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRequestBatchSend}
                      disabled={pendingInLeva.length === 0}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {pendingInLeva.length === 0
                          ? 'Leva concluída'
                          : `Disparar ${pendingInLeva.length} pendentes`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {(currentTarget || statusNotice) && (
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  {currentTarget ? (
                    <span className="text-slate-700">
                      Enviando agora para{' '}
                      <strong className="font-mono text-slate-900">
                        {currentTarget}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-slate-700">{statusNotice}</span>
                  )}
                  <span className="text-slate-500 font-mono tabular-nums">
                    {sentCountInLeva}/{activeLeva.contacts.length}
                  </span>
                </div>
              )}

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 w-14">#</th>
                      <th className="py-2.5 px-4">Nome</th>
                      <th className="py-2.5 px-4">E-mail</th>
                      <th className="py-2.5 px-4">Status do Envio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {activeLeva.contacts.map((contact, idx) => {
                      const sent = sentEmails[contact.email];
                      const failed = failedEmails[contact.email];
                      const isCurrent = currentTarget === contact.email;

                      return (
                        <tr
                          key={contact.id}
                          className={`h-10 ${
                            isCurrent ? 'bg-sky-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2 px-4 font-mono text-slate-400 tabular-nums">
                            {activeLeva.startIndex + idx}
                          </td>
                          <td className="py-2 px-4 font-medium text-slate-900">
                            {contact.displayName || 'Olá!'}
                          </td>
                          <td className="py-2 px-4 font-mono text-slate-700">
                            {contact.email}
                          </td>
                          <td className="py-2 px-4">
                            {sent ? (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                                <CheckCircle2
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Enviado</span>
                              </span>
                            ) : isCurrent ? (
                              <span className="inline-flex items-center gap-1.5 text-[#037EF3] font-medium">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Enviando...</span>
                              </span>
                            ) : failed ? (
                              <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                                <AlertCircle
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="truncate max-w-[220px]">
                                  {failed.error}
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-500">Na fila</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {sentCountInLeva > 0 && dispatchState === 'idle' && (
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Envios já realizados nesta leva ficam marcados para evitar
                    duplicidade.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onResetBatchProgress(
                        activeLeva.contacts.map((c) => c.email)
                      )
                    }
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Resetar marcações desta leva</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmDispatchModal
        open={confirmState.open}
        mode={confirmState.mode}
        senderEmail={senderEmail || 'Conta conectada'}
        recipientCount={pendingInLeva.length}
        batchLabel={activeLeva?.label}
        testTargetEmail={(testEmail || senderEmail).trim()}
        estimatedMinutes={estimatedMinutes}
        subject={config.subject}
        onConfirm={executeConfirmedSend}
        onCancel={() => setConfirmState({ open: false, mode: 'batch' })}
      />
    </div>
  );
}
