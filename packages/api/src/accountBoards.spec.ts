import { afterEach, describe, expect, test, vi } from 'vitest';
import { AccountBoardError, requestAccountBoards } from './accountBoards';

function respondWith(response: Response): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (): Promise<Response> => response),
  );
}

async function errorCode(): Promise<string> {
  const error: unknown = await requestAccountBoards(
    '/api/boards',
    'csrf',
    new AbortController().signal,
  ).catch((caught: unknown): unknown => caught);
  expect(error).toBeInstanceOf(AccountBoardError);
  return (error as AccountBoardError).code;
}

describe('requestAccountBoards', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('reads an import conflict from a 409 JSON body', async () => {
    respondWith(Response.json({ error: 'import_conflict' }, { status: 409 }));
    expect(await errorCode()).toBe('import_conflict');
  });

  test('treats a 409 whose body is not JSON as a revision conflict', async () => {
    respondWith(new Response('<html>Conflict</html>', { status: 409 }));
    expect(await errorCode()).toBe('revision_conflict');
  });
});
