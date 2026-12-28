import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { formBody, InvalidRequest } from './form-body.js';

function request(
  chunks: Buffer[],
  contentType = 'application/x-www-form-urlencoded',
): IncomingMessage {
  return Object.assign(Readable.from(chunks), {
    headers: { 'content-type': contentType },
  }) as unknown as IncomingMessage;
}

test('keeps a UTF-8 character that is split across chunks', async (): Promise<void> => {
  const bytes = Buffer.from('state=caf\u00e9&name=\u00e9\u{1f600}', 'utf8');
  for (let split = 1; split < bytes.length; split += 1) {
    const fields = await formBody(request([bytes.subarray(0, split), bytes.subarray(split)]));
    assert.equal(fields.get('state'), 'caf\u00e9');
    assert.equal(fields.get('name'), '\u00e9\u{1f600}');
  }
});

test('rejects bodies that are not forms or are over 16 KB', async (): Promise<void> => {
  await assert.rejects(formBody(request([Buffer.from('{}')], 'application/json')), InvalidRequest);
  await formBody(request([Buffer.alloc(16384, 'a')]));
  await assert.rejects(
    formBody(request([Buffer.alloc(16384, 'a'), Buffer.from('a')])),
    /Body exceeds 16 KB/,
  );
});
