import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLevas,
  EXCLUDED_DISPATCH_EMAILS,
  formatDisplayName,
  getDispatchableContacts,
  parseContactsFromSpreadsheet,
  sanitizeEmailCell,
} from './contacts';

test('sanitizeEmailCell removes CRM labels and picks valid primary from multi-email cells', () => {
  const single = sanitizeEmailCell('lead1@exemplo.com (Outro)');
  assert.equal(single.isValid, true);
  assert.equal(single.email, 'lead1@exemplo.com');

  const multi = sanitizeEmailCell('lead1@exemplo.com (Outro), lead2@exemplo.com (Casa)');
  assert.equal(multi.isValid, true);
  assert.equal(multi.email, 'lead1@exemplo.com');
  assert.deepEqual(multi.alternateEmails, ['lead2@exemplo.com']);
});

test('sanitizeEmailCell catches typos and suggests fixes', () => {
  const missingDot = sanitizeEmailCell('lead@hotmailcom (Outro)');
  assert.equal(missingDot.isValid, false);
  assert.equal(missingDot.suggestedFix, 'lead@hotmail.com');

  const clm = sanitizeEmailCell('lead@gmail.clm (Outro)');
  assert.equal(clm.isValid, false);
  assert.equal(clm.suggestedFix, 'lead@gmail.com');
});

test('parseContactsFromSpreadsheet deduplicates by email and enforces exclusion list', () => {
  const blocked = Array.from(EXCLUDED_DISPATCH_EMAILS)[0];
  const csv = [
    'Nome,Email,Telefone,Data,Idade,Produto',
    'ANA,ana@exemplo.com (Outro),21900000001,01/01/2000,25 anos,Voluntário Global',
    'Ana,ana@exemplo.com (Casa),21900000001,01/01/2000,25 anos,Voluntário Global',
    `Bloqueado,${blocked},,,25 anos,Talento Global`,
    'Proxy,p_abc@inbound.aiesec.org (Outro),,,25 anos,Talento Global',
  ].join('\n');

  const parsed = parseContactsFromSpreadsheet(csv);
  assert.equal(parsed.stats.validUnique, 2);
  assert.equal(parsed.stats.duplicatesRemoved, 1);
  assert.equal(parsed.stats.inboundProxyCount, 1);

  const dispatchable = getDispatchableContacts(parsed.contacts, { excludeInboundProxy: true });
  assert.equal(dispatchable.length, 1);
  assert.equal(dispatchable[0].email, 'ana@exemplo.com');
});

test('formatDisplayName handles prepositions and placeholders', () => {
  assert.equal(formatDisplayName('maria silva de souza'), 'Maria Silva de Souza');
  assert.equal(formatDisplayName('Não citado'), '');
});

test('buildLevas splits contacts into deterministic batches', () => {
  const fakeContacts = Array.from({ length: 320 }, (_, i) => ({
    id: `id-${i}`,
    rowNumber: i + 2,
    rawName: `Pessoa ${i + 1}`,
    displayName: `Pessoa ${i + 1}`,
    firstName: 'Pessoa',
    rawEmail: `p${i}@exemplo.com`,
    email: `p${i}@exemplo.com`,
    alternateEmails: [],
    phone: '',
    product: 'Voluntário Global',
    status: 'valid' as const,
    isInboundProxy: false,
  }));

  const levas = buildLevas(fakeContacts, 150);
  assert.equal(levas.length, 3);
  assert.equal(levas[0].label, 'Leva 1 (1–150)');
  assert.equal(levas[2].contacts.length, 20);
});
