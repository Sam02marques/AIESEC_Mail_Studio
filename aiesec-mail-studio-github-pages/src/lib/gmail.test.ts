import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GmailApiDisabledError,
  GmailAuthExpiredError,
  GmailRateLimitError,
  parseGmailErrorResponse,
} from './gmail';

test('parseGmailErrorResponse detects disabled Gmail API and extracts activation URL', () => {
  const err = parseGmailErrorResponse(403, {
    error: {
      code: 403,
      message:
        'Gmail API has not been used in project 935508189877 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=935508189877 then retry.',
    },
  });

  assert.ok(err instanceof GmailApiDisabledError);
  assert.equal(
    err.activationUrl,
    'https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=935508189877'
  );
  assert.equal(err.projectId, '935508189877');
});

test('parseGmailErrorResponse handles 401 and 429 cleanly', () => {
  assert.ok(parseGmailErrorResponse(401, {}) instanceof GmailAuthExpiredError);
  assert.ok(parseGmailErrorResponse(429, {}) instanceof GmailRateLimitError);
  assert.ok(
    parseGmailErrorResponse(403, {
      error: { message: 'User-rate limit exceeded' },
    }) instanceof GmailRateLimitError
  );
});
