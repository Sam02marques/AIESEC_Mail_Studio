import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMimeMessage,
  DEFAULT_CAMPAIGN_CONFIG,
  formatGreetingLine,
  renderEmailHtml,
  renderEmailPlainText,
} from './emailTemplate';

test('formatGreetingLine handles full name, first name only, and single-letter fallback', () => {
  assert.equal(
    formatGreetingLine('Olá, {{nome}}!', { displayName: 'Ana Clara', firstName: 'Ana' }, false),
    'Olá, Ana Clara!'
  );
  assert.equal(
    formatGreetingLine('Olá, {{nome}}!', { displayName: 'Ana Clara', firstName: 'Ana' }, true),
    'Olá, Ana!'
  );
  assert.equal(
    formatGreetingLine('Olá, {{nome}}!', { displayName: 'F', firstName: 'F' }, false),
    'Olá!'
  );
});

test('renderEmailHtml renders bullet list, CTA link, and omits image row when empty', () => {
  const html = renderEmailHtml(DEFAULT_CAMPAIGN_CONFIG, {
    displayName: 'Ana',
    firstName: 'Ana',
  });
  assert.ok(html.includes('Olá, Ana!'));
  assert.ok(html.includes('<ul '));
  assert.ok(html.includes(DEFAULT_CAMPAIGN_CONFIG.ctaUrl));
  assert.equal(html.includes('<img '), false);
});

test('renderEmailPlainText strips inline markdown', () => {
  const text = renderEmailPlainText(DEFAULT_CAMPAIGN_CONFIG, {
    displayName: 'Ana',
    firstName: 'Ana',
  });
  assert.equal(text.includes('**'), false);
  assert.ok(text.includes(DEFAULT_CAMPAIGN_CONFIG.ctaUrl));
});

test('buildMimeMessage produces base64url RFC-2822 payload', () => {
  const raw = buildMimeMessage({
    toEmail: 'contato@exemplo.com',
    toName: 'Ana',
    fromEmail: 'remetente@exemplo.com',
    subject: 'Teste',
    plainText: 'Oi',
    html: '<p>Oi</p>',
  });
  assert.ok(raw.length > 20);
  assert.equal(raw.includes('+'), false);
  assert.equal(raw.includes('/'), false);
});
