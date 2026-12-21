import { useState } from 'react';
import { Check, Code2, Copy, Download, FileCode2 } from 'lucide-react';
import { exportCleanCsv, type ParsedContact } from '../utils/contacts';
import {
  generateAppsScriptCode,
  renderEmailHtml,
  type EmailCampaignConfig,
} from '../utils/emailTemplate';

interface AppsScriptExportProps {
  config: EmailCampaignConfig;
  dispatchableContacts: ParsedContact[];
}

export function AppsScriptExport({
  config,
  dispatchableContacts,
}: AppsScriptExportProps) {
  const [copiedBlock, setCopiedBlock] = useState<'script' | 'html' | null>(null);

  const sampleContact = dispatchableContacts[0] ?? {
    displayName: 'Victor',
    firstName: 'Victor',
  };

  const appsScriptCode = generateAppsScriptCode(config);
  const htmlCode = renderEmailHtml(
    config,
    sampleContact,
    'COLE_AQUI_A_URL_PUBLICA_DA_IMAGEM'
  );

  const handleCopy = async (text: string, block: 'script' | 'html') => {
    await navigator.clipboard.writeText(text);
    setCopiedBlock(block);
    setTimeout(() => setCopiedBlock(null), 2000);
  };

  const handleDownloadCleanForSheets = () => {
    const csv = exportCleanCsv(dispatchableContacts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'planilha-higienizada-apps-script.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Alternativa: Google Apps Script & HTML
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Caso queira agendar levas automáticas direto no Google Sheets sem manter
            o navegador aberto, copie o script abaixo (envio 1-a-1 sem BCC).
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCleanForSheets}
          disabled={dispatchableContacts.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Baixar CSV limpo ({dispatchableContacts.length})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Apps Script */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#037EF3]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                Google Apps Script (Code.gs)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(appsScriptCode, 'script')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {copiedBlock === 'script' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copiar script</span>
                </>
              )}
            </button>
          </div>
          <div className="p-4 text-xs text-slate-600 border-b border-slate-100 space-y-1">
            <p>
              1. Abra o CSV limpo no Google Sheets (colunas: Nome, Email, Produto,
              Telefone e adicione Status na coluna E).
            </p>
            <p>
              2. Vá em <strong>Extensões → Apps Script</strong>, cole o código e
              execute <code>dispararCampanhaAiesecEmLeva</code> (150 por execução).
            </p>
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-800 bg-slate-50 overflow-x-auto max-h-[420px] overflow-y-auto leading-relaxed">
            {appsScriptCode}
          </pre>
        </div>

        {/* HTML Email Source */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[#037EF3]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                Código HTML do E-mail (380px centralizado)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(htmlCode, 'html')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {copiedBlock === 'html' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copiar HTML</span>
                </>
              )}
            </button>
          </div>
          <div className="p-4 text-xs text-slate-600 border-b border-slate-100">
            Compatível com Gmail, Outlook e Apple Mail. No disparo direto por este
            app, a arte vai incorporada automaticamente via MIME (sem precisar
            hospedar).
          </div>
          <pre className="p-4 text-[11px] font-mono text-slate-800 bg-slate-50 overflow-x-auto max-h-[420px] overflow-y-auto leading-relaxed">
            {htmlCode}
          </pre>
        </div>
      </div>
    </div>
  );
}
