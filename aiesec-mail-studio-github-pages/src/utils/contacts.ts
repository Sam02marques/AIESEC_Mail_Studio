export type ContactStatus = 'valid' | 'invalid' | 'duplicate';

export interface ParsedContact {
  id: string;
  rowNumber: number;
  rawName: string;
  displayName: string;
  firstName: string;
  rawEmail: string;
  email: string;
  alternateEmails: string[];
  phone: string;
  product: string;
  status: ContactStatus;
  invalidReason?: string;
  suggestedFix?: string;
  isInboundProxy: boolean;
  duplicateOfRow?: number;
}

export interface BatchLeva {
  batchNumber: number;
  label: string;
  startIndex: number;
  endIndex: number;
  contacts: ParsedContact[];
}

export interface ParseOptions {
  excludeInboundProxy?: boolean;
}

const PREPOSITIONS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

const INVALID_TLD_TYPOS: Record<string, string> = {
  comv: 'com',
  clm: 'com',
  cmo: 'com',
  con: 'com',
  ocm: 'com',
  vom: 'com',
  xom: 'com',
  cim: 'com',
  comm: 'com',
  coom: 'com',
};

const INVALID_DOMAIN_TYPOS: Record<string, string> = {
  'gmalil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.com.br': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmailcom': 'hotmail.com',
  'gmailcom': 'gmail.com',
  'outlookcom': 'outlook.com',
};

export const EXCLUDED_DISPATCH_EMAILS: ReadonlySet<string> = new Set([
  '1marco.antoniojuniorr@gmail.com',
  'amandavazpimentel19@gmail.com',
  'anaclaraferreiramota10@gamil.com',
  'arthursoaresbalee@gmail.com',
  'caiofsousa@outlook.com',
  'carmefelgueiras16@gmail.com',
  'direcao.egb@id.uff.br',
  'direcao.iacs@id.uff.br',
  'direcao.ichf@id.uff.br',
  'eduardamarins@outlook.com',
  'emahowb@gmail.com',
  'franciisco.fmff@hotmail.com',
  'gutavo.cformoso@gmail.com',
  'josehumbertf32@gmail.com',
  'juliana.dias@aiesec.org.br',
  'kauamiloni9@gmail.com',
  'lizacerq@gmail.com',
  'luisaandradeps@gmail.com',
  'matianaamorim2507@gmail.com',
  'melocalebe255@gmail.com',
  'pedro.mendes@email.com',
  'renato.silsoares@gnail.com',
]);

/**
 * Parses CSV, TSV, or semicolon-delimited spreadsheet text respecting RFC-4180 quotes.
 */
export function parseDelimitedRows(rawText: string): string[][] {
  const normalized = rawText.replace(/^\uFEFF/, '').trim();
  if (!normalized) return [];

  // Detect delimiter from first line outside quotes
  const firstLineEnd = normalized.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? normalized : normalized.slice(0, firstLineEnd);
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function detectDelimiter(headerLine: string): string {
  let inQuotes = false;
  let tabs = 0;
  let commas = 0;
  let semicolons = 0;

  for (const ch of headerLine) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '\t') tabs++;
      else if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
    }
  }

  if (tabs >= commas && tabs >= semicolons && tabs > 0) return '\t';
  if (semicolons > commas) return ';';
  return ',';
}

export function formatDisplayName(rawName: string): string {
  const cleaned = rawName.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (
    lower === 'não citado' ||
    lower === 'nao citado' ||
    lower === 'não informado' ||
    lower === 'nao informado' ||
    lower === '.' ||
    lower === '-'
  ) {
    return '';
  }

  return cleaned
    .split(' ')
    .map((word, index) => {
      const wLower = word.toLowerCase();
      if (index > 0 && PREPOSITIONS.has(wLower)) {
        return wLower;
      }
      return wLower.charAt(0).toUpperCase() + wLower.slice(1);
    })
    .join(' ');
}

export function extractFirstName(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return '';
  const first = trimmed.split(/\s+/)[0] ?? '';
  return first;
}

export function sanitizeEmailCell(rawCell: string): {
  email: string;
  alternateEmails: string[];
  isValid: boolean;
  invalidReason?: string;
  suggestedFix?: string;
  isInboundProxy: boolean;
} {
  const trimmed = rawCell.trim();
  if (!trimmed) {
    return {
      email: '',
      alternateEmails: [],
      isValid: false,
      invalidReason: 'E-mail vazio na planilha',
      isInboundProxy: false,
    };
  }

  // Split cells that contain multiple emails separated by comma or semicolon
  const candidates = trimmed
    .split(/[,;]+/)
    .map((part) => part.replace(/\([^)]*\)/g, '').trim().toLowerCase())
    .filter((part) => part.length > 0);

  if (candidates.length === 0) {
    return {
      email: '',
      alternateEmails: [],
      isValid: false,
      invalidReason: 'Sem endereço de e-mail válido',
      isInboundProxy: false,
    };
  }

  const evaluated = candidates.map((candidate) => validateSingleEmail(candidate));
  const validCandidates = evaluated.filter((item) => item.isValid);

  if (validCandidates.length > 0) {
    const primary = validCandidates[0];
    const alternates = validCandidates
      .slice(1)
      .map((item) => item.email)
      .filter((addr) => addr !== primary.email);

    return {
      email: primary.email,
      alternateEmails: alternates,
      isValid: true,
      isInboundProxy: primary.isInboundProxy,
    };
  }

  const firstAttempt = evaluated[0];
  return {
    email: firstAttempt.email,
    alternateEmails: [],
    isValid: false,
    invalidReason: firstAttempt.invalidReason,
    suggestedFix: firstAttempt.suggestedFix,
    isInboundProxy: false,
  };
}

function validateSingleEmail(candidate: string): {
  email: string;
  isValid: boolean;
  invalidReason?: string;
  suggestedFix?: string;
  isInboundProxy: boolean;
} {
  const clean = candidate.replace(/^<|>$/g, '').trim();

  if (EXCLUDED_DISPATCH_EMAILS.has(clean.toLowerCase())) {
    return {
      email: clean.toLowerCase(),
      isValid: false,
      invalidReason: 'Removido da lista de disparos',
      isInboundProxy: false,
    };
  }

  if (
    !clean ||
    clean === '.' ||
    clean === '-' ||
    clean.includes('não citado') ||
    clean.includes('nao citado') ||
    clean.includes('não informado') ||
    clean === '#error!'
  ) {
    return {
      email: clean,
      isValid: false,
      invalidReason: 'Marcador vazio / não informado',
      isInboundProxy: false,
    };
  }

  if (/\s/.test(clean)) {
    return {
      email: clean,
      isValid: false,
      invalidReason: 'Contém espaços no endereço',
      isInboundProxy: false,
    };
  }

  if (!clean.includes('@')) {
    const gmailMatch = clean.match(/^([a-z0-9._+-]+)gmail\.com$/i);
    return {
      email: clean,
      isValid: false,
      invalidReason: 'Falta o símbolo @',
      suggestedFix: gmailMatch ? `${gmailMatch[1]}@gmail.com` : undefined,
      isInboundProxy: false,
    };
  }

  const parts = clean.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      email: clean,
      isValid: false,
      invalidReason: 'Formato inválido de @',
      isInboundProxy: false,
    };
  }

  const [localPart, domain] = parts;

  if (INVALID_DOMAIN_TYPOS[domain]) {
    return {
      email: clean,
      isValid: false,
      invalidReason: `Erro de digitação no domínio (${domain})`,
      suggestedFix: `${localPart}@${INVALID_DOMAIN_TYPOS[domain]}`,
      isInboundProxy: false,
    };
  }

  if (!domain.includes('.')) {
    const guessed = domain === 'gmail' || domain === 'hotmail' || domain === 'outlook' ? `${localPart}@${domain}.com` : undefined;
    return {
      email: clean,
      isValid: false,
      invalidReason: `Domínio incompleto (${domain})`,
      suggestedFix: guessed,
      isInboundProxy: false,
    };
  }

  const domainLabels = domain.split('.');
  const tld = domainLabels[domainLabels.length - 1];

  if (INVALID_TLD_TYPOS[tld]) {
    const fixedDomain = [...domainLabels.slice(0, -1), INVALID_TLD_TYPOS[tld]].join('.');
    return {
      email: clean,
      isValid: false,
      invalidReason: `Extensão inválida (.${tld})`,
      suggestedFix: `${localPart}@${fixedDomain}`,
      isInboundProxy: false,
    };
  }

  // Flag known Brazilian typo gmail.com.br (usually meant gmail.com) — wait: let's check our dataset:
  // Known typo domain gmail.com.br is already handled in INVALID_DOMAIN_TYPOS above.
  // Let's keep .com.br flagged or valid? Wait: gmail.com.br DOES NOT exist as a valid MX domain (Gmail MX is gmail.com, gmail.com.br bounces!).
  // Wait - already handled in INVALID_DOMAIN_TYPOS above! Good catch!

  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
  if (!emailRegex.test(clean) || tld.length < 2 || domainLabels.some((lbl) => lbl.length === 0)) {
    return {
      email: clean,
      isValid: false,
      invalidReason: 'Sintaxe de e-mail inválida',
      isInboundProxy: false,
    };
  }

  const isInboundProxy = domain === 'inbound.aiesec.org';

  return {
    email: clean,
    isValid: true,
    isInboundProxy,
  };
}

export function parseContactsFromSpreadsheet(rawText: string): {
  contacts: ParsedContact[];
  stats: {
    totalRows: number;
    validUnique: number;
    duplicatesRemoved: number;
    invalidCount: number;
    inboundProxyCount: number;
  };
} {
  const rows = parseDelimitedRows(rawText);
  if (rows.length === 0) {
    return {
      contacts: [],
      stats: {
        totalRows: 0,
        validUnique: 0,
        duplicatesRemoved: 0,
        invalidCount: 0,
        inboundProxyCount: 0,
      },
    };
  }

  // Detect header row
  const firstRowLower = rows[0].map((c) => c.toLowerCase());
  const hasHeader =
    firstRowLower.some((c) => c.includes('email') || c.includes('e-mail')) ||
    firstRowLower.some((c) => c === 'nome' || c === 'name');

  let nameCol = 0;
  let emailCol = 1;
  let phoneCol = 2;
  let productCol = 5;

  if (hasHeader) {
    const foundName = firstRowLower.findIndex((c) => c.includes('nome') || c === 'name');
    const foundEmail = firstRowLower.findIndex((c) => c.includes('email') || c.includes('e-mail'));
    const foundPhone = firstRowLower.findIndex((c) => c.includes('telefone') || c.includes('whatsapp') || c.includes('celular'));
    const foundProduct = firstRowLower.findIndex((c) => c.includes('produto') || c.includes('programa'));

    if (foundName !== -1) nameCol = foundName;
    if (foundEmail !== -1) emailCol = foundEmail;
    if (foundPhone !== -1) phoneCol = foundPhone;
    if (foundProduct !== -1) productCol = foundProduct;
  }

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const seenEmails = new Map<string, number>();
  const contacts: ParsedContact[] = [];

  let validUnique = 0;
  let duplicatesRemoved = 0;
  let invalidCount = 0;
  let inboundProxyCount = 0;

  dataRows.forEach((cols, idx) => {
    const rowNumber = hasHeader ? idx + 2 : idx + 1;
    const rawName = cols[nameCol] ?? '';
    const rawEmail = cols[emailCol] ?? '';
    const rawPhone = (cols[phoneCol] ?? '').replace(/\([^)]*\)/g, '').trim();
    const product = cols[productCol] ?? '';

    const displayName = formatDisplayName(rawName);
    const firstName = extractFirstName(displayName);
    const sanitized = sanitizeEmailCell(rawEmail);

    let status: ContactStatus = 'valid';
    let duplicateOfRow: number | undefined;

    if (!sanitized.isValid) {
      status = 'invalid';
      invalidCount++;
    } else if (seenEmails.has(sanitized.email)) {
      status = 'duplicate';
      duplicateOfRow = seenEmails.get(sanitized.email);
      duplicatesRemoved++;
    } else {
      seenEmails.set(sanitized.email, rowNumber);
      validUnique++;
      if (sanitized.isInboundProxy) {
        inboundProxyCount++;
      }
    }

    contacts.push({
      id: `row-${rowNumber}-${sanitized.email || idx}`,
      rowNumber,
      rawName,
      displayName,
      firstName,
      rawEmail,
      email: sanitized.email,
      alternateEmails: sanitized.alternateEmails,
      phone: rawPhone === '#ERROR!' ? '' : rawPhone,
      product,
      status,
      invalidReason: sanitized.invalidReason,
      suggestedFix: sanitized.suggestedFix,
      isInboundProxy: sanitized.isInboundProxy,
      duplicateOfRow,
    });
  });

  return {
    contacts,
    stats: {
      totalRows: dataRows.length,
      validUnique,
      duplicatesRemoved,
      invalidCount,
      inboundProxyCount,
    },
  };
}

export function getDispatchableContacts(
  contacts: ParsedContact[],
  options: ParseOptions = { excludeInboundProxy: true }
): ParsedContact[] {
  return contacts.filter((c) => {
    if (c.status !== 'valid') return false;
    if (EXCLUDED_DISPATCH_EMAILS.has(c.email.toLowerCase())) return false;
    if (options.excludeInboundProxy && c.isInboundProxy) return false;
    return true;
  });
}

export function buildLevas(contacts: ParsedContact[], batchSize: number): BatchLeva[] {
  const safeSize = Math.max(10, Math.min(500, Math.floor(batchSize) || 150));
  const levas: BatchLeva[] = [];

  for (let i = 0; i < contacts.length; i += safeSize) {
    const slice = contacts.slice(i, i + safeSize);
    const batchNumber = levas.length + 1;
    const startIndex = i + 1;
    const endIndex = i + slice.length;
    levas.push({
      batchNumber,
      label: `Leva ${batchNumber} (${startIndex}–${endIndex})`,
      startIndex,
      endIndex,
      contacts: slice,
    });
  }

  return levas;
}

export function exportCleanCsv(contacts: ParsedContact[]): string {
  const header = 'Nome,Email,Produto,Telefone';
  const lines = contacts.map((c) => {
    const escape = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };
    return [
      escape(c.displayName || c.rawName),
      escape(c.email),
      escape(c.product),
      escape(c.phone),
    ].join(',');
  });
  return [header, ...lines].join('\n');
}
