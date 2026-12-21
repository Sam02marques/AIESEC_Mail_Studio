import { useMemo, useState, type ChangeEvent } from 'react';
import {
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  exportCleanCsv,
  type ParsedContact,
} from '../utils/contacts';

type ContactFilter = 'valid' | 'invalid' | 'duplicate' | 'inbound';

interface ContactsWorkspaceProps {
  contacts: ParsedContact[];
  stats: {
    totalRows: number;
    validUnique: number;
    duplicatesRemoved: number;
    invalidCount: number;
    inboundProxyCount: number;
  };
  dispatchableCount: number;
  excludeInboundProxy: boolean;
  onToggleExcludeInbound: (exclude: boolean) => void;
  sentEmails: Record<string, { sentAt: string; messageId: string }>;
  selectedPreviewId: string;
  onSelectPreview: (contactId: string) => void;
  onImportCsvText: (rawText: string) => void;
  onLoadDefaultLeads: () => void;
  onClearLeads: () => void;
  onApplySuggestedFix: (contactId: string) => void;
  onNavigateToDispatch: () => void;
}

export function ContactsWorkspace({
  contacts,
  stats,
  dispatchableCount,
  excludeInboundProxy,
  onToggleExcludeInbound,
  sentEmails,
  selectedPreviewId,
  onSelectPreview,
  onImportCsvText,
  onLoadDefaultLeads: _onLoadDefaultLeads,
  onClearLeads,
  onApplySuggestedFix,
  onNavigateToDispatch,
}: ContactsWorkspaceProps) {
  const [filter, setFilter] = useState<ContactFilter>('valid');
  const [searchQuery, setSearchQuery] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteBuffer, setPasteBuffer] = useState('');

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filter === 'valid') {
        if (c.status !== 'valid') return false;
        if (excludeInboundProxy && c.isInboundProxy) return false;
      } else if (filter === 'invalid') {
        if (c.status !== 'invalid') return false;
      } else if (filter === 'duplicate') {
        if (c.status !== 'duplicate') return false;
      } else if (filter === 'inbound') {
        if (c.status !== 'valid' || !c.isInboundProxy) return false;
      }

      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.rawName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.rawEmail.toLowerCase().includes(q) ||
        c.product.toLowerCase().includes(q)
      );
    });
  }, [contacts, filter, excludeInboundProxy, searchQuery]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportCsvText(text);
    e.target.value = '';
  };

  const handlePasteSubmit = () => {
    if (!pasteBuffer.trim()) return;
    onImportCsvText(pasteBuffer);
    setPasteBuffer('');
    setPasteOpen(false);
  };

  const handleExportCleanCsv = () => {
    const validContacts = contacts.filter(
      (c) => c.status === 'valid' && !(excludeInboundProxy && c.isInboundProxy)
    );
    const csv = exportCleanCsv(validContacts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'leads-blue-november-limpo.csv';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const fixableCount = useMemo(
    () => contacts.filter((c) => c.status === 'invalid' && c.suggestedFix).length,
    [contacts]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Base de Contatos & Higienização
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Importe ou cole a planilha completa (até 1.200+ leads). O sistema remove
            rótulos do CRM, deduplica e-mails e separa em levas seguras.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Importar CSV</span>
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={() => setPasteOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Colar planilha</span>
          </button>

          <button
            type="button"
            onClick={handleExportCleanCsv}
            disabled={dispatchableCount === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exportar CSV limpo</span>
          </button>

          <button
            type="button"
            onClick={onNavigateToDispatch}
            disabled={dispatchableCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Ir para Disparo em Levas ({dispatchableCount})</span>
          </button>
        </div>
      </div>

      {pasteOpen && (
        <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Colar dados da planilha (CSV, TSV ou Google Sheets)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cole todas as linhas com ou sem cabeçalho. As colunas Nome e Email são
                detectadas automaticamente.
              </p>
            </div>
            
          </div>

          <textarea
            value={pasteBuffer}
            onChange={(e) => setPasteBuffer(e.target.value)}
            rows={6}
            placeholder="Nome,Email,Telefone,Data,Idade,Produto&#10;Ana,contato@exemplo.com (Outro),..."
            aria-label="Conteúdo da planilha para importar"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-mono text-slate-900 focus:bg-white focus:border-[#037EF3] focus:outline-none"
          />

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handlePasteSubmit}
              disabled={!pasteBuffer.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#037EF3] rounded-lg hover:bg-[#0268cc] disabled:opacity-50 cursor-pointer"
            >
              Processar e higienizar lista
            </button>
          </div>
        </div>
      )}

      {/* 4-column tabular KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Linhas na planilha</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {stats.totalRows}
          </div>
          <div className="mt-1 text-xs text-slate-500">Total importado</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Prontos para envio</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums font-mono">
            {dispatchableCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            E-mails válidos e únicos
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Duplicados removidos</div>
          <div className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums font-mono">
            {stats.duplicatesRemoved}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Evita disparo repetido
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Inválidos / Proxy AIESEC
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums font-mono">
            {stats.invalidCount}
            <span className="text-sm font-normal text-slate-400 mx-1.5">/</span>
            {stats.inboundProxyCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {fixableCount > 0
              ? `${fixableCount} com sugestão de correção`
              : 'Sem endereço válido'}
          </div>
        </div>
      </div>

      {/* Filter bar + Search */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setFilter('valid')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'valid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Válidos ({dispatchableCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('invalid')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'invalid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inválidos ({stats.invalidCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('duplicate')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'duplicate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Duplicados ({stats.duplicatesRemoved})
            </button>
            <button
              type="button"
              onClick={() => setFilter('inbound')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'inbound'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              @inbound.aiesec.org ({stats.inboundProxyCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excludeInboundProxy}
                onChange={(e) => onToggleExcludeInbound(e.target.checked)}
                className="rounded border-slate-300 text-[#037EF3] focus:ring-[#037EF3]"
              />
              <span>Excluir @inbound.aiesec.org da fila</span>
            </label>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nome, e-mail ou produto..."
                aria-label="Buscar contatos na lista"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#037EF3] focus:outline-none w-60"
              />
            </div>

            {contacts.length > 0 && (
              <button
                type="button"
                onClick={onClearLeads}
                aria-label="Limpar lista de contatos"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpar</span>
              </button>
            )}
          </div>
        </div>

        {/* High-density data grid */}
        {contacts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">
              Nenhum contato carregado no momento
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Importe seu arquivo CSV ou cole as linhas da sua planilha para começar.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              
              <button
                type="button"
                onClick={() => setPasteOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Colar planilha
              </button>
            </div>
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Nenhum registro encontrado para este filtro ou termo de busca.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-4 w-16">Linha</th>
                  <th className="py-2.5 px-4">Nome na Saudação</th>
                  <th className="py-2.5 px-4">E-mail Higienizado</th>
                  <th className="py-2.5 px-4">Produto</th>
                  <th className="py-2.5 px-4">Situação</th>
                  <th className="py-2.5 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredContacts.slice(0, 300).map((contact) => {
                  const isSent = Boolean(sentEmails[contact.email]);
                  const isPreviewed = contact.id === selectedPreviewId;

                  return (
                    <tr
                      key={contact.id}
                      className={`h-10 transition-colors ${
                        isPreviewed ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-4 font-mono text-slate-400 tabular-nums">
                        {contact.rowNumber}
                      </td>
                      <td className="py-2 px-4 font-medium text-slate-900">
                        {contact.displayName || (
                          <span className="text-slate-400 italic">Sem nome (Olá!)</span>
                        )}
                      </td>
                      <td className="py-2 px-4 font-mono text-slate-700">
                        <div>{contact.email || contact.rawEmail || '—'}</div>
                        {contact.alternateEmails.length > 0 && (
                          <div className="text-[11px] text-slate-400">
                            alt: {contact.alternateEmails.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-4 text-slate-600 max-w-[180px] truncate">
                        {contact.product || '—'}
                      </td>
                      <td className="py-2 px-4">
                        {contact.status === 'valid' ? (
                          isSent ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Enviado
                            </span>
                          ) : contact.isInboundProxy ? (
                            <span className="text-amber-700 font-medium">
                              Proxy AIESEC
                            </span>
                          ) : (
                            <span className="text-slate-600">Pronto</span>
                          )
                        ) : contact.status === 'duplicate' ? (
                          <span className="text-amber-700">
                            Duplicado · linha {contact.duplicateOfRow}
                          </span>
                        ) : (
                          <span className="text-red-700">
                            {contact.invalidReason}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        {contact.status === 'valid' && (
                          <button
                            type="button"
                            onClick={() => onSelectPreview(contact.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#037EF3] hover:underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Prévia</span>
                          </button>
                        )}
                        {contact.status === 'invalid' && contact.suggestedFix && (
                          <button
                            type="button"
                            onClick={() => onApplySuggestedFix(contact.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Corrigir para {contact.suggestedFix}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredContacts.length > 300 && (
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
                Mostrando os primeiros 300 de {filteredContacts.length} registros
                filtrados. Use a busca para localizar um contato específico (todos os{' '}
                {dispatchableCount} válidos serão incluídos nas levas).
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
