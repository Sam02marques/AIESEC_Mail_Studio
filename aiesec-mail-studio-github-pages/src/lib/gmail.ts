import {
  buildMimeMessage,
  uint8ArrayToBase64,
  type InlineImagePayload,
} from '../utils/emailTemplate';

export interface GmailSendResult {
  id: string;
  threadId?: string;
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Sessão do Gmail expirada. Reconecte sua conta Google.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

export class GmailRateLimitError extends Error {
  constructor(message = 'Limite temporário de envio do Gmail atingido. Aguarde alguns segundos.') {
    super(message);
    this.name = 'GmailRateLimitError';
  }
}

export class GmailApiDisabledError extends Error {
  readonly activationUrl: string;
  readonly projectId: string;

  constructor(
    activationUrl = 'https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=935508189877',
    projectId = '935508189877'
  ) {
    super(
      `A Gmail API ainda está desativada no projeto Google Cloud (${projectId}). Ative a API no link abaixo, aguarde 1–2 minutos e tente novamente.`
    );
    this.name = 'GmailApiDisabledError';
    this.activationUrl = activationUrl;
    this.projectId = projectId;
  }
}

export function parseGmailErrorResponse(
  status: number,
  data: unknown
): Error {
  if (status === 401) {
    return new GmailAuthExpiredError();
  }

  if (status === 429) {
    return new GmailRateLimitError();
  }

  const errObj = (data as { error?: { message?: string; details?: Array<{ reason?: string; metadata?: Record<string, string> }> } })?.error;
  const apiMessage =
    typeof errObj?.message === 'string' && errObj.message.trim()
      ? errObj.message
      : `Erro Gmail API (${status})`;

  const details = Array.isArray(errObj?.details) ? errObj.details : [];
  const disabledDetail = details.find(
    (d) =>
      d?.reason === 'SERVICE_DISABLED' ||
      d?.metadata?.service === 'gmail.googleapis.com'
  );

  const lowerMsg = apiMessage.toLowerCase();
  if (
    disabledDetail ||
    lowerMsg.includes('has not been used in project') ||
    (lowerMsg.includes('gmail.googleapis.com') && lowerMsg.includes('disabled'))
  ) {
    const urlMatch = apiMessage.match(
      /https:\/\/console\.developers\.google\.com\/apis\/api\/gmail\.googleapis\.com\/overview\?project=[0-9]+/
    );
    const activationUrl =
      disabledDetail?.metadata?.activationUrl ||
      urlMatch?.[0] ||
      'https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=935508189877';
    const projectMatch = activationUrl.match(/project=([0-9]+)/);
    const projectId =
      disabledDetail?.metadata?.consumer?.replace('projects/', '') ||
      projectMatch?.[1] ||
      '935508189877';

    return new GmailApiDisabledError(activationUrl, projectId);
  }

  if (status === 403 && lowerMsg.includes('rate')) {
    return new GmailRateLimitError(apiMessage);
  }

  return new Error(apiMessage);
}

export async function fetchImageAsInlinePayload(
  url: string,
  contentId = 'blue-november-art'
): Promise<InlineImagePayload | undefined> {
  if (!url) return undefined;

  if (url.startsWith('data:')) {
    const match = url.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return undefined;
    const mimeType = match[1];
    const ext = mimeType.includes('png') ? 'png' : 'jpg';
    return {
      mimeType,
      filename: `blue-november-aiesec.${ext}`,
      base64Data: match[2],
      contentId,
    };
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Não foi possível carregar a arte (${res.status}).`);
  }
  const blob = await res.blob();
  const buffer = await blob.arrayBuffer();
  const base64Data = uint8ArrayToBase64(new Uint8Array(buffer));
  const mimeType = blob.type || 'image/jpeg';
  const ext = mimeType.includes('png') ? 'png' : 'jpg';

  return {
    mimeType,
    filename: `blue-november-aiesec.${ext}`,
    base64Data,
    contentId,
  };
}

export async function sendIndividualGmail(params: {
  accessToken: string;
  toEmail: string;
  toName?: string;
  fromEmail?: string;
  subject: string;
  plainText: string;
  html: string;
  inlineImage?: InlineImagePayload;
}): Promise<GmailSendResult> {
  const raw = buildMimeMessage({
    toEmail: params.toEmail,
    toName: params.toName,
    fromEmail: params.fromEmail,
    subject: params.subject,
    plainText: params.plainText,
    html: params.html,
    inlineImage: params.inlineImage,
  });

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 25000);

  let response: Response;
  try {
    response = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
        signal: controller.signal,
      }
    );
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Tempo limite excedido ao enviar pela Gmail API. Tentando seguir...');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  if (response.status === 401) {
    throw new GmailAuthExpiredError();
  }

  if (response.status === 429) {
    throw new GmailRateLimitError();
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw parseGmailErrorResponse(response.status, data);
  }

  return {
    id: data.id,
    threadId: data.threadId,
  };
}
