import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FileCode2,
  Mail,
  Send,
  Users,
} from 'lucide-react';
import {
  buildLevas,
  getDispatchableContacts,
  parseContactsFromSpreadsheet,
  sanitizeEmailCell,
  type ParsedContact,
} from './utils/contacts';
import {
  DEFAULT_CAMPAIGN_CONFIG,
  type EmailCampaignConfig,
} from './utils/emailTemplate';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
  subscribeTokenChanges,
} from './lib/auth';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ContactsWorkspace } from './components/ContactsWorkspace';
import { CampaignEditor } from './components/CampaignEditor';
import {
  BatchDispatcher,
  type FailedRecord,
  type SentRecord,
} from './components/BatchDispatcher';
import { AppsScriptExport } from './components/AppsScriptExport';

type ActiveSection = 'contacts' | 'editor' | 'dispatch' | 'export';

const SENT_STORAGE_KEY = 'aiesec_bn_sent_v1';
const FAILED_STORAGE_KEY = 'aiesec_bn_failed_v1';

function loadJsonRecord<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, T>;
  } catch {
    return {};
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('contacts');
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [contacts, setContacts] = useState<ParsedContact[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);
  const [excludeInboundProxy, setExcludeInboundProxy] = useState(true);

  const [campaignConfig, setCampaignConfig] = useState<EmailCampaignConfig>(
    DEFAULT_CAMPAIGN_CONFIG
  );
  const [previewIndex, setPreviewIndex] = useState(0);
  const [batchSize, setBatchSize] = useState(150);
  const [selectedBatchNumber, setSelectedBatchNumber] = useState(1);

  const [sentEmails, setSentEmails] = useState<Record<string, SentRecord>>(() =>
    loadJsonRecord<SentRecord>(SENT_STORAGE_KEY)
  );
  const [failedEmails, setFailedEmails] = useState<Record<string, FailedRecord>>(
    () => loadJsonRecord<FailedRecord>(FAILED_STORAGE_KEY)
  );

  const applyParsedCsv = useCallback((rawText: string) => {
    const parsed = parseContactsFromSpreadsheet(rawText);
    setContacts(parsed.contacts);
    setPreviewIndex(0);
    setSelectedBatchNumber(1);
  }, []);

  const loadDefaultLeads = useCallback(() => {}, []);

  useEffect(() => {
    const unsubscribeAuth = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setAccessToken(token);
      },
      (firebaseUser) => {
        setUser(firebaseUser);
        setAccessToken(null);
      }
    );
    const unsubscribeToken = subscribeTokenChanges((token) => {
      setAccessToken(token);
    });
    return () => {
      unsubscribeAuth();
      unsubscribeToken();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SENT_STORAGE_KEY, JSON.stringify(sentEmails));
    } catch {
      // Ignore storage quota errors
    }
  }, [sentEmails]);

  useEffect(() => {
    try {
      localStorage.setItem(FAILED_STORAGE_KEY, JSON.stringify(failedEmails));
    } catch {
      // Ignore storage quota errors
    }
  }, [failedEmails]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn(user?.email || undefined);
      setUser(result.user);
      setAccessToken(result.accessToken);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a autenticação com o Google.';
      setAuthError(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleTokenExpired = useCallback(() => {
    clearAccessToken();
    setAccessToken(null);
  }, []);

  const handleLogout = async () => {
    await logout();
    clearAccessToken();
    setUser(null);
    setAccessToken(null);
  };

  const stats = useMemo(() => {
    let validUnique = 0;
    let duplicatesRemoved = 0;
    let invalidCount = 0;
    let inboundProxyCount = 0;

    for (const c of contacts) {
      if (c.status === 'valid') {
        validUnique++;
        if (c.isInboundProxy) inboundProxyCount++;
      } else if (c.status === 'duplicate') {
        duplicatesRemoved++;
      } else {
        invalidCount++;
      }
    }

    return {
      totalRows: contacts.length,
      validUnique,
      duplicatesRemoved,
      invalidCount,
      inboundProxyCount,
    };
  }, [contacts]);

  const dispatchableContacts = useMemo(
    () => getDispatchableContacts(contacts, { excludeInboundProxy }),
    [contacts, excludeInboundProxy]
  );

  const levas = useMemo(
    () => buildLevas(dispatchableContacts, batchSize),
    [dispatchableContacts, batchSize]
  );

  const selectedPreviewContact = dispatchableContacts[previewIndex];

  const handleSelectPreview = (contactId: string) => {
    const idx = dispatchableContacts.findIndex((c) => c.id === contactId);
    if (idx !== -1) {
      setPreviewIndex(idx);
      setActiveSection('editor');
    }
  };

  const handleApplySuggestedFix = (contactId: string) => {
    setContacts((prev) => {
      const existingByEmail = new Map<string, number>();
      for (const c of prev) {
        if (c.status === 'valid' && !existingByEmail.has(c.email)) {
          existingByEmail.set(c.email, c.rowNumber);
        }
      }

      return prev.map((c) => {
        if (c.id !== contactId || !c.suggestedFix) return c;
        const checked = sanitizeEmailCell(c.suggestedFix);
        if (!checked.isValid) return c;

        const existingRow = existingByEmail.get(checked.email);
        if (existingRow !== undefined) {
          return {
            ...c,
            email: checked.email,
            status: 'duplicate' as const,
            duplicateOfRow: existingRow,
            invalidReason: undefined,
            suggestedFix: undefined,
            isInboundProxy: checked.isInboundProxy,
          };
        }

        existingByEmail.set(checked.email, c.rowNumber);
        return {
          ...c,
          email: checked.email,
          status: 'valid' as const,
          duplicateOfRow: undefined,
          invalidReason: undefined,
          suggestedFix: undefined,
          isInboundProxy: checked.isInboundProxy,
        };
      });
    });
  };

  const handleMarkSent = useCallback((email: string, messageId: string) => {
    setSentEmails((prev) => ({
      ...prev,
      [email]: { sentAt: new Date().toISOString(), messageId },
    }));
    setFailedEmails((prev) => {
      if (!prev[email]) return prev;
      const next = { ...prev };
      delete next[email];
      return next;
    });
  }, []);

  const handleMarkFailed = useCallback((email: string, error: string) => {
    setFailedEmails((prev) => ({
      ...prev,
      [email]: { error, failedAt: new Date().toISOString() },
    }));
  }, []);

  const handleResetBatchProgress = useCallback((emails: string[]) => {
    const emailSet = new Set(emails);
    setSentEmails((prev) => {
      const next: Record<string, SentRecord> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (!emailSet.has(key)) next[key] = val;
      }
      return next;
    });
    setFailedEmails((prev) => {
      const next: Record<string, FailedRecord> = {};
      for (const [key, val] of Object.entries(prev)) {
        if (!emailSet.has(key)) next[key] = val;
      }
      return next;
    });
  }, []);

  const totalSentCount = useMemo(
    () => dispatchableContacts.filter((c) => Boolean(sentEmails[c.email])).length,
    [dispatchableContacts, sentEmails]
  );

  const navItems: Array<{
    id: ActiveSection;
    label: string;
    mobileLabel: string;
    detail: string;
    icon: typeof Users;
  }> = [
    {
      id: 'contacts',
      label: 'Base de Contatos',
      mobileLabel: 'Contatos',
      detail: `${dispatchableContacts.length}`,
      icon: Users,
    },
    {
      id: 'editor',
      label: 'Mensagem & Arte',
      mobileLabel: 'Mensagem',
      detail: `${campaignConfig.artworkWidthPx}px`,
      icon: Mail,
    },
    {
      id: 'dispatch',
      label: 'Disparo em Levas',
      mobileLabel: 'Disparos',
      detail: `${totalSentCount}/${dispatchableContacts.length}`,
      icon: Send,
    },
    {
      id: 'export',
      label: 'Apps Script & HTML',
      mobileLabel: 'Apps Script',
      detail: 'GS',
      icon: FileCode2,
    },
  ];

  const sectionLabels: Record<ActiveSection, string> = {
    contacts: 'PSEL AIESEC · Base de Contatos',
    editor: 'PSEL AIESEC · Mensagem & Arte',
    dispatch: 'PSEL AIESEC · Disparo em Levas',
    export: 'PSEL AIESEC · Apps Script & HTML',
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
          AIESEC Mail Studio
        </span>

        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                activeSection === item.id
                  ? 'text-slate-900 border-[#037EF3] font-semibold'
                  : 'text-slate-600 border-transparent hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <GoogleSignInButton
          user={user}
          hasToken={Boolean(accessToken)}
          isLoggingIn={isLoggingIn}
          onLogin={handleLogin}
          onLogout={handleLogout}
        />
      </header>

      {/* Mobile section switcher */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden bg-white border-b border-slate-200 px-2 py-1.5 grid grid-cols-4 gap-1"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveSection(item.id)}
            className={`px-1.5 py-2 text-[11px] font-semibold rounded-md text-center whitespace-nowrap cursor-pointer transition-colors ${
              activeSection === item.id
                ? 'bg-sky-50 text-[#037EF3]'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {item.mobileLabel}
          </button>
        ))}
      </nav>

      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-72 shrink-0 bg-white border-r border-slate-200 flex-col justify-between p-4">
          <div className="space-y-1">
            <div className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Fluxo da Campanha
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-50 text-[#037EF3] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                    {item.detail}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 px-3 space-y-2 text-xs text-slate-500">
            <div className="font-semibold text-slate-800">
              Estratégia Anti-Spam
            </div>
            <p className="leading-relaxed">
              Envio individualizado (To: único) em levas de {batchSize} contatos
              com pausa entre envios, evitando bloqueio por cópia oculta.
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 max-w-[1280px] mx-auto w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{sectionLabels[activeSection]}</span>
            <span className="tabular-nums">
              {levas.length} levas configuradas · {totalSentCount} de{' '}
              {dispatchableContacts.length} enviados
            </span>
          </div>

          {authError && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800">
              {authError}
            </div>
          )}

          {isLoadingLeads ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Carregando e higienizando planilha de contatos...
            </div>
          ) : (
            <>
              {activeSection === 'contacts' && (
                <ContactsWorkspace
                  contacts={contacts}
                  stats={stats}
                  dispatchableCount={dispatchableContacts.length}
                  excludeInboundProxy={excludeInboundProxy}
                  onToggleExcludeInbound={setExcludeInboundProxy}
                  sentEmails={sentEmails}
                  selectedPreviewId={selectedPreviewContact?.id ?? ''}
                  onSelectPreview={handleSelectPreview}
                  onImportCsvText={applyParsedCsv}
                  onLoadDefaultLeads={loadDefaultLeads}
                  onClearLeads={() => {
                    setContacts([]);
                  }}
                  onApplySuggestedFix={handleApplySuggestedFix}
                  onNavigateToDispatch={() => setActiveSection('dispatch')}
                />
              )}

              {activeSection === 'editor' && (
                <CampaignEditor
                  config={campaignConfig}
                  onChange={setCampaignConfig}
                  previewContacts={dispatchableContacts}
                  previewIndex={previewIndex}
                  onPreviewIndexChange={setPreviewIndex}
                  senderEmail={user?.email || ''}
                />
              )}

              {/* Keep BatchDispatcher mounted so switching tabs mid-batch never aborts or resets the running leva */}
              <div className={activeSection === 'dispatch' ? 'block' : 'hidden'}>
                <BatchDispatcher
                  levas={levas}
                  batchSize={batchSize}
                  onBatchSizeChange={(size) => {
                    setBatchSize(size);
                    setSelectedBatchNumber(1);
                  }}
                  selectedBatchNumber={selectedBatchNumber}
                  onSelectBatchNumber={setSelectedBatchNumber}
                  config={campaignConfig}
                  sentEmails={sentEmails}
                  failedEmails={failedEmails}
                  onMarkSent={handleMarkSent}
                  onMarkFailed={handleMarkFailed}
                  onResetBatchProgress={handleResetBatchProgress}
                  accessToken={accessToken}
                  senderEmail={user?.email || ''}
                  onRequireAuth={handleLogin}
                  onTokenExpired={handleTokenExpired}
                  onOpenAppsScript={() => setActiveSection('export')}
                />
              </div>

              {activeSection === 'export' && (
                <AppsScriptExport
                  config={campaignConfig}
                  dispatchableContacts={dispatchableContacts}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
