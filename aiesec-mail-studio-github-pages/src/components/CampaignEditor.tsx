import { useState, type ChangeEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Monitor,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import type { ParsedContact } from '../utils/contacts';
import {
  DEFAULT_ARTWORK_PATH,
  DEFAULT_CAMPAIGN_CONFIG,
  renderEmailHtml,
  type EmailCampaignConfig,
} from '../utils/emailTemplate';

interface CampaignEditorProps {
  config: EmailCampaignConfig;
  onChange: (next: EmailCampaignConfig) => void;
  previewContacts: ParsedContact[];
  previewIndex: number;
  onPreviewIndexChange: (index: number) => void;
  senderEmail: string;
}

export function CampaignEditor({
  config,
  onChange,
  previewContacts,
  previewIndex,
  onPreviewIndexChange,
  senderEmail,
}: CampaignEditorProps) {
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [imageError, setImageError] = useState(false);

  const safeIndex =
    previewContacts.length > 0
      ? Math.min(previewIndex, previewContacts.length - 1)
      : 0;
  const activeContact = previewContacts[safeIndex] ?? {
    id: 'sample',
    rowNumber: 1,
    rawName: 'Ana Exemplo',
    displayName: 'Ana Exemplo',
    firstName: 'Ana',
    rawEmail: 'contato@exemplo.com',
    email: 'contato@exemplo.com',
    alternateEmails: [],
    phone: '',
    product: 'Talento Global Short Term',
    status: 'valid' as const,
    isInboundProxy: false,
  };

  const handleArtworkFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageError(false);
        onChange({ ...config, artworkUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const previewHtml = renderEmailHtml(config, activeContact);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Mensagem, Arte (380px) & Prévia
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Personalize o texto e confira exatamente como cada pessoa receberá o
            e-mail individual na caixa de entrada.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setImageError(false);
            onChange(DEFAULT_CAMPAIGN_CONFIG);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Restaurar padrão da campanha</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Form Editor */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <label
              htmlFor="email-subject"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Assunto do e-mail
            </label>
            <input
              id="email-subject"
              type="text"
              value={config.subject}
              onChange={(e) => onChange({ ...config, subject: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#037EF3] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="email-greeting"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Saudação personalizada
              </label>
              <input
                id="email-greeting"
                type="text"
                value={config.greetingTemplate}
                onChange={(e) =>
                  onChange({ ...config, greetingTemplate: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#037EF3] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Formato do {"{{nome}}"}
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChange({ ...config, useFirstNameOnly: false })}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    !config.useFirstNameOnly
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Nome completo
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...config, useFirstNameOnly: true })}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    config.useFirstNameOnly
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  1º nome
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="email-intro"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Texto de abertura (antes da arte)
            </label>
            <textarea
              id="email-intro"
              rows={12}
              value={config.introText}
              onChange={(e) => onChange({ ...config, introText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-[#037EF3] focus:outline-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-slate-700">
                Arte centralizada (incorporada no corpo)
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {config.artworkWidthPx}px
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-16 h-20 rounded-lg border border-slate-200 bg-slate-950 overflow-hidden shrink-0 flex items-center justify-center">
                {config.artworkUrl && !imageError ? (
                  <img
                    src={config.artworkUrl}
                    alt="Miniatura da arte PSEL AIESEC"
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400 text-center px-1">
                    Arte
                  </span>
                )}
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{config.artworkUrl ? 'Trocar arte' : 'Enviar arte'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleArtworkFile}
                      className="sr-only"
                    />
                  </label>
                  {config.artworkUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageError(false);
                        onChange({ ...config, artworkUrl: DEFAULT_ARTWORK_PATH });
                      }}
                      className="text-xs font-medium text-[#037EF3] hover:underline cursor-pointer"
                    >
                      Remover arte
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="artwork-width"
                    className="text-xs text-slate-500 whitespace-nowrap"
                  >
                    Largura (px):
                  </label>
                  <input
                    id="artwork-width"
                    type="range"
                    min={260}
                    max={520}
                    step={10}
                    value={config.artworkWidthPx}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        artworkWidthPx: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[#037EF3]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="email-warning"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Aviso de prazo promocional
            </label>
            <input
              id="email-warning"
              type="text"
              value={config.warningText}
              onChange={(e) => onChange({ ...config, warningText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#037EF3] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="email-cta-label"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Texto do botão (CTA)
              </label>
              <input
                id="email-cta-label"
                type="text"
                value={config.ctaLabel}
                onChange={(e) => onChange({ ...config, ctaLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#037EF3] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="email-cta-url"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Link do formulário
              </label>
              <input
                id="email-cta-url"
                type="url"
                value={config.ctaUrl}
                onChange={(e) => onChange({ ...config, ctaUrl: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#037EF3] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="email-closing"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Fechamento
            </label>
            <textarea
              id="email-closing"
              rows={2}
              value={config.closingText}
              onChange={(e) => onChange({ ...config, closingText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 leading-relaxed focus:border-[#037EF3] focus:outline-none"
            />
          </div>
        </div>

        {/* Right: Live Email Client Preview */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onPreviewIndexChange(
                    safeIndex > 0 ? safeIndex - 1 : Math.max(0, previewContacts.length - 1)
                  )
                }
                aria-label="Contato anterior na prévia"
                className="p-1.5 rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="text-xs font-medium text-slate-700 tabular-nums">
                Prévia #{safeIndex + 1} de {Math.max(1, previewContacts.length)}:{' '}
                <strong className="text-slate-900">
                  {activeContact.displayName || activeContact.email}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  onPreviewIndexChange(
                    previewContacts.length > 0
                      ? (safeIndex + 1) % previewContacts.length
                      : 0
                  )
                }
                aria-label="Próximo contato na prévia"
                className="p-1.5 rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                aria-label="Prévia em tela desktop"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewportMode === 'desktop'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                aria-label="Prévia em tela celular"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewportMode === 'mobile'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Celular</span>
              </button>
            </div>
          </div>

          {/* Realistic Gmail header summary */}
          <div className="px-5 py-3 border-b border-slate-200 text-xs space-y-1 bg-white">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 w-14 shrink-0">De:</span>
              <span className="font-mono text-slate-700">
                {senderEmail || 'seuemail@aiesec.org.br'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 w-14 shrink-0">Para:</span>
              <span className="font-mono text-slate-900 font-medium">
                {activeContact.displayName
                  ? `${activeContact.displayName} <${activeContact.email}>`
                  : activeContact.email}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 w-14 shrink-0">Assunto:</span>
              <span className="font-semibold text-slate-900">{config.subject}</span>
            </div>
          </div>

          <div className="p-4 bg-slate-100 flex justify-center">
            <iframe
              title="Prévia do e-mail AIESEC"
              srcDoc={previewHtml}
              className={`bg-white rounded-lg border border-slate-200 transition-all ${
                viewportMode === 'mobile' ? 'w-[375px] h-[720px]' : 'w-full h-[760px]'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
