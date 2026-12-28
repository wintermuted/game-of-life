import type { IncomingMessage } from 'node:http';

/** The largest form body accepted, in bytes (16 KB). */
const MAX_FORM_BODY_BYTES = 16384;

/** An error for a malformed request, answered with `400` and its message. */
export class InvalidRequest extends Error {}

/**
 * Reads a URL-encoded form body.
 *
 * Decodes the whole body as UTF-8 at once, so a character split across chunks is kept whole.
 *
 * @throws `InvalidRequest` if the body is not a form or is over 16 KB.
 */
export async function formBody(request: IncomingMessage): Promise<URLSearchParams> {
  if (request.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    throw new InvalidRequest('Expected form body.');
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > MAX_FORM_BODY_BYTES) throw new InvalidRequest('Body exceeds 16 KB.');
    chunks.push(buffer);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}
