import type { ParsedContact } from './contacts';

export interface EmailCampaignConfig {
  subject: string;
  greetingTemplate: string;
  introText: string;
  artworkUrl: string;
  artworkWidthPx: number;
  warningText: string;
  ctaLabel: string;
  ctaUrl: string;
  closingText: string;
  useFirstNameOnly: boolean;
}

export const DEFAULT_ARTWORK_PATH = '';

export const DEFAULT_CAMPAIGN_CONFIG: EmailCampaignConfig = {
  subject: 'AIESEC: Você vai deixar passar?',
  greetingTemplate: 'Olá, {{nome}}!',
  introText: [
    'Você sabe qual é o coração da AIESEC? O intercâmbio.',
    '',
    'Presente em mais de 100 países e gerida por jovens de 18 a 30 anos, a AIESEC atua para desenvolver liderança jovem por meio de experiências de intercâmbio voluntário, profissional e educacional. **As inscrições para o Processo Seletivo da AIESEC no Rio de Janeiro estão abertas** para quem quer viver isso de perto.',
    '',
    'Como membro, você ajuda a construir e gerir essas oportunidades na prática, trabalhando com áreas como Marketing, Vendas, Gestão de Pessoas, Finanças e Relações Internacionais, enquanto ganha vivência real e networking global antes mesmo de se formar.',
    '',
    '* Foco na atividade-fim: entenda e atue no ecossistema de intercâmbios da maior organização jovem do mundo.',
    '',
    '* Prática na graduação: aplique habilidades de gestão e comunicação em um ambiente jovem e dinâmico.',
    '',
    'Aberto a todos: qualquer curso e período (18 a 30 anos).',
  ].join('\n'),
  artworkUrl: DEFAULT_ARTWORK_PATH,
  artworkWidthPx: 380,
  warningText: '⚠️ Atenção: As vagas são limitadas e encerram em breve',
  ctaLabel: 'Quero fazer parte da AIESEC',
  ctaUrl: 'https://aiesec.org.br/membresia/',
  closingText: 'Não deixe essa oportunidade passar, nos vemos por aí!',
  useFirstNameOnly: false,
};

export function resolveRecipientGreetingName(
  contact: Pick<ParsedContact, 'displayName' | 'firstName'>,
  useFirstNameOnly: boolean
): string {
  const raw = useFirstNameOnly ? contact.firstName : contact.displayName;
  const trimmed = raw.trim();
  // Avoid awkward single-letter names like "F"
  if (!trimmed || trimmed.length < 2) {
    return '';
  }
  return trimmed;
}

export function formatGreetingLine(
  greetingTemplate: string,
  contact: Pick<ParsedContact, 'displayName' | 'firstName'>,
  useFirstNameOnly: boolean
): string {
  const name = resolveRecipientGreetingName(contact, useFirstNameOnly);
  if (!name) {
    // Graceful fallback when spreadsheet has missing or placeholder name
    return 'Olá!';
  }
  return greetingTemplate.replace(/\{\{\s*nome\s*\}\}/gi, name);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripInlineMarkdown(value: string): string {
  return value.replace(/\*\*([^*]+)\*\*/g, '$1');
}

function formatInlineRichTextHtml(value: string): string {
  return value
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const inner = escapeHtml(part.slice(2, -2));
        return `<strong style="font-weight:700;color:#037EF3;background-color:#eff6ff;padding:1px 5px;border-radius:4px;">${inner}</strong>`;
      }
      return escapeHtml(part);
    })
    .join('');
}

function formatIntroBlocksHtml(introText: string, compact = false): string {
  const lines = introText.split(/\r?\n/);
  const tokens: Array<
    { type: 'p'; lines: string[] } | { type: 'ul'; items: string[] }
  > = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (/^[*-]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^[*-]\s+/.test(cur)) {
          items.push(cur.replace(/^[*-]\s+/, ''));
          i++;
        } else if (!cur) {
          // Keep looking ahead across blank lines to see if the list continues
          let nextNonEmpty = i + 1;
          while (nextNonEmpty < lines.length && !lines[nextNonEmpty].trim()) {
            nextNonEmpty++;
          }
          if (
            nextNonEmpty < lines.length &&
            /^[*-]\s+/.test(lines[nextNonEmpty].trim())
          ) {
            i = nextNonEmpty;
          } else {
            break;
          }
        } else {
          break;
        }
      }
      tokens.push({ type: 'ul', items });
    } else {
      const pLines: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur || /^[*-]\s+/.test(cur)) break;
        pLines.push(formatInlineRichTextHtml(cur));
        i++;
      }
      tokens.push({ type: 'p', lines: pLines });
    }
  }

  return tokens
    .map((tok, idx) => {
      const marginBottom = idx === tokens.length - 1 ? '0' : '14px';
      if (tok.type === 'ul') {
        const liHtml = tok.items
          .map(
            (item, itemIdx) =>
              `<li style="margin:${itemIdx < tok.items.length - 1 ? '0 0 6px 0' : '0'};">${formatInlineRichTextHtml(item)}</li>`
          )
          .join('');
        return compact
          ? `<ul style="margin:0 0 ${marginBottom} 0;padding-left:20px;">${liHtml}</ul>`
          : `<ul style="margin:0 0 ${marginBottom} 0;padding-left:20px;font-size:15px;line-height:1.65;color:#334155;">${liHtml}</ul>`;
      }
      return compact
        ? `<p style="margin:0 0 ${marginBottom} 0;">${tok.lines.join('<br />')}</p>`
        : `<p style="margin:0 0 ${marginBottom} 0;font-size:15px;line-height:1.65;color:#334155;">${tok.lines.join('<br />')}</p>`;
    })
    .join(compact ? '' : '\n              ');
}

export function renderEmailHtml(
  config: EmailCampaignConfig,
  contact: Pick<ParsedContact, 'displayName' | 'firstName'>,
  imageSrcOverride?: string
): string {
  const greeting = formatGreetingLine(
    config.greetingTemplate,
    contact,
    config.useFirstNameOnly
  );
  const safeGreeting = escapeHtml(greeting);
  const safeIntroHtml = formatIntroBlocksHtml(config.introText);
  const safeWarning = escapeHtml(config.warningText);
  const safeCtaLabel = escapeHtml(config.ctaLabel);
  const safeCtaUrl = escapeHtml(config.ctaUrl);
  const safeClosing = escapeHtml(config.closingText).replace(/\n/g, '<br />');
  const rawImgSrc = imageSrcOverride !== undefined ? imageSrcOverride : config.artworkUrl;
  const imgSrc = rawImgSrc ? escapeHtml(rawImgSrc) : '';
  const widthPx = Math.max(240, Math.min(600, config.artworkWidthPx || 380));

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(config.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f4f6f9;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 16px 28px;font-size:16px;line-height:1.6;color:#0f172a;">
              <p style="margin:0 0 14px 0;font-weight:700;font-size:17px;color:#0f172a;">${safeGreeting}</p>
              ${safeIntroHtml}
            </td>
          </tr>
${imgSrc ? `          <tr>
            <td align="center" style="padding:12px 20px 16px 20px;">
              <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-block;">
                <img src="${imgSrc}" alt="Processo Seletivo (PSEL) AIESEC no Rio de Janeiro" width="${widthPx}" style="display:block;width:${widthPx}px;max-width:100%;height:auto;border:0;border-radius:8px;margin:0 auto;" />
              </a>
            </td>
          </tr>` : ''}
          <tr>
            <td style="padding:4px 28px 16px 28px;font-size:15px;line-height:1.6;color:#0f172a;">
              <p style="margin:0;padding:12px 16px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:14px;line-height:1.55;color:#92400e;font-weight:600;">
                ${safeWarning}
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:6px 28px 20px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
                <tr>
                  <td align="center" bgcolor="#037EF3" style="border-radius:8px;background-color:#037EF3;">
                    <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;letter-spacing:0.4px;border-radius:8px;">
                      ${safeCtaLabel}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px 28px;font-size:15px;line-height:1.65;color:#334155;">
              <p style="margin:0;">${safeClosing}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailPlainText(
  config: EmailCampaignConfig,
  contact: Pick<ParsedContact, 'displayName' | 'firstName'>
): string {
  const greeting = formatGreetingLine(
    config.greetingTemplate,
    contact,
    config.useFirstNameOnly
  );
  return [
    greeting,
    '',
    stripInlineMarkdown(config.introText),
    '',
    config.warningText,
    '',
    `${config.ctaLabel}: ${config.ctaUrl}`,
    '',
    config.closingText,
  ].join('\n');
}

export function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return uint8ArrayToBase64(bytes);
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeMimeHeaderUtf8(value: string): string {
  return `=?UTF-8?B?${utf8ToBase64(value)}?=`;
}

export interface InlineImagePayload {
  mimeType: string;
  filename: string;
  base64Data: string;
  contentId: string;
}

export function buildMimeMessage(params: {
  toEmail: string;
  toName?: string;
  fromEmail?: string;
  subject: string;
  plainText: string;
  html: string;
  inlineImage?: InlineImagePayload;
}): string {
  const altBoundary = `alt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const relBoundary = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const safeTo =
    params.toName && params.toName.trim().length > 0
      ? `${encodeMimeHeaderUtf8(params.toName.trim())} <${params.toEmail}>`
      : params.toEmail;

  const headers: string[] = [
    'MIME-Version: 1.0',
    ...(params.fromEmail ? [`From: ${params.fromEmail}`] : []),
    `To: ${safeTo}`,
    `Subject: ${encodeMimeHeaderUtf8(params.subject)}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(utf8ToBase64(params.plainText)),
    '',
    `--${altBoundary}`,
  ];

  if (params.inlineImage) {
    headers.push(
      `Content-Type: ${params.inlineImage.mimeType}; name="${params.inlineImage.filename}"`,
      `Content-Disposition: inline; filename="${params.inlineImage.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${params.inlineImage.contentId}>`
    );
    // Replace ordering: multipart/related must wrap HTML + inline image!
    headers.splice(
      headers.length - 4,
      4,
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      '',
      `--${relBoundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(utf8ToBase64(params.html)),
      '',
      `--${relBoundary}`,
      `Content-Type: ${params.inlineImage.mimeType}; name="${params.inlineImage.filename}"`,
      `Content-Disposition: inline; filename="${params.inlineImage.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${params.inlineImage.contentId}>`,
      '',
      wrapBase64(params.inlineImage.base64Data),
      '',
      `--${relBoundary}--`
    );
  } else {
    headers.push(
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(utf8ToBase64(params.html))
    );
  }

  headers.push('', `--${altBoundary}--`, '');

  const rawMime = headers.join('\r\n');
  return toBase64Url(utf8ToBase64(rawMime));
}

function wrapBase64(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += 76) {
    lines.push(clean.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

export function generateAppsScriptCode(config: EmailCampaignConfig): string {
  const introHtml = formatIntroBlocksHtml(config.introText, true);

  return `/**
 * Disparo Individual PSEL — AIESEC no Rio de Janeiro
 * Envia 1 e-mail personalizado por destinatário (sem cópia oculta / BCC)
 * utilizando o CSV limpo exportado (Colunas: A=Nome | B=Email | C=Produto | D=Telefone | E=Status)
 */
function dispararCampanhaAiesecEmLeva() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = sheet.getDataRange().getValues();
  var ASSUNTO = ${JSON.stringify(config.subject)};
  var LINK_FORM = ${JSON.stringify(config.ctaUrl)};
  var IMAGEM_PUBLICA_URL = "COLE_AQUI_A_URL_PUBLICA_DA_ARTE_OU_DRIVE_DIRETO";
  var LIMITE_LEVA = 150; // Máximo por execução para evitar timeout do Apps Script
  var enviadosNestaLeva = 0;

  for (var i = 1; i < data.length; i++) {
    if (enviadosNestaLeva >= LIMITE_LEVA) break;

    var nome = String(data[i][0] || "").trim();
    var email = String(data[i][1] || "").trim();
    var status = String(data[i][4] || "").trim();

    if (!email || status === "ENVIADO") continue;

    var saudacao = nome && nome.length > 1
      ? ${JSON.stringify(config.greetingTemplate)}.replace("{{nome}}", nome)
      : "Olá!";

    var textoPlano = [
      saudacao,
      "",
      ${JSON.stringify(stripInlineMarkdown(config.introText))},
      "",
      ${JSON.stringify(config.warningText)},
      "",
      ${JSON.stringify(config.ctaLabel)} + ": " + LINK_FORM,
      "",
      ${JSON.stringify(config.closingText)}
    ].join("\\n");

    var html =
      '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;line-height:1.6;">' +
      '<p style="font-weight:bold;font-size:17px;">' + saudacao + '</p>' +
      ${JSON.stringify(introHtml)} +
      '<div style="text-align:center;margin:20px 0;">' +
      '<img src="' + IMAGEM_PUBLICA_URL + '" width="${config.artworkWidthPx}" style="width:${config.artworkWidthPx}px;max-width:100%;height:auto;border-radius:8px;" alt="Processo Seletivo AIESEC" />' +
      '</div>' +
      '<p style="background:#fffbeb;border:1px solid #fde68a;padding:12px;border-radius:8px;color:#92400e;font-weight:bold;">' + ${JSON.stringify(config.warningText)} + '</p>' +
      '<p style="text-align:center;margin:24px 0;">' +
      '<a href="' + LINK_FORM + '" style="background:#037EF3;color:#ffffff;padding:14px 28px;text-decoration:none;font-weight:bold;border-radius:8px;display:inline-block;">' + ${JSON.stringify(config.ctaLabel)} + '</a>' +
      '</p>' +
      '<p>' + ${JSON.stringify(config.closingText)} + '</p>' +
      '</div>';

    try {
      GmailApp.sendEmail(email, ASSUNTO, textoPlano, { htmlBody: html });
      sheet.getRange(i + 1, 5).setValue("ENVIADO");
      enviadosNestaLeva++;
      Utilities.sleep(2500); // Pausa segura de 2,5s entre envios individuais
    } catch (err) {
      sheet.getRange(i + 1, 5).setValue("ERRO: " + err.message);
    }
  }
}
`;
}
