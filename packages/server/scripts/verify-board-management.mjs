import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function verifyBoardManagement({ page, api, panel, list, preserved, evidence, pass }) {
  const initial = await api(page, '/api/boards');
  await page.screenshot({ path: join(evidence, 'board-management-before.png') });
  await panel.getByRole('button', { name: 'Choose browser boards' }).click();
  await panel.getByRole('checkbox', { name: 'Browser original', exact: true }).check();
  await panel.getByRole('checkbox', { name: 'Browser companion', exact: true }).check();
  await panel.getByRole('button', { name: 'Review selected copies / retry' }).click();
  await panel.getByText(/Copy 2 selected board.*to account/).waitFor();
  assert.equal(
    (await api(page, '/api/boards')).body.length,
    initial.body.length,
    'Selection and review must not upload sources.',
  );
  let calls = 0;
  let commitFailed = false;
  await page.route('**/api/boards/import', async (route) => {
    calls += 1;
    if (calls === 2) {
      try {
        const request = route.request();
        const url = new URL(request.url());
        const committed = await page
          .context()
          .request.post(`http://127.0.0.1:${url.port}${url.pathname}`, {
            headers: { ...request.headers(), host: url.host },
            data: request.postDataBuffer(),
          });
        commitFailed = committed.status() !== 200;
      } catch {
        commitFailed = true;
      } finally {
        await route.abort('failed');
      }
    } else await route.continue();
  });
  await panel.getByRole('button', { name: 'Confirm copy to this account' }).click();
  await panel.getByRole('alert').filter({ hasText: 'Copying stopped' }).waitFor();
  assert.equal(commitFailed, false, 'The response-loss fixture must commit successfully.');
  assert.equal(await panel.getByText(/Copy confirmed/).count(), 1);
  const partial = await api(page, '/api/boards');
  assert.equal(
    partial.body.length,
    initial.body.length + 2,
    'The lost response fixture committed the second source.',
  );
  await preserved();
  await panel.getByRole('button', { name: 'Review selected copies / retry' }).click();
  await panel.getByText(/Copy 1 selected board.*to account/).waitFor();
  await panel.getByRole('button', { name: 'Confirm copy to this account' }).click();
  await panel
    .getByText(/Copy confirmed/)
    .nth(1)
    .waitFor();
  assert.equal(calls, 3, 'Only the unconfirmed source is retried.');
  await page.unroute('**/api/boards/import');
  assert.equal(
    (await api(page, '/api/boards')).body.length,
    partial.body.length,
    'A committed response loss and retry must not duplicate a copy.',
  );
  await preserved();
  await list();
  const copy = partial.body.find((entry) => entry.title === 'Browser original');
  const original = (await api(page, `/api/boards/${copy.id}`)).body;
  assert.deepEqual(original.grid, { '-1,2': '#abcdef', '0,2': '#123456' });
  assert.equal(original.rulesLocked, false);
  await panel.getByRole('button', { name: 'Delete Browser original', exact: true }).click();
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal((await api(page, `/api/boards/${copy.id}`)).status, 200);
  // Change outside the UI after the listed revision was displayed.
  const newer = await api(page, `/api/boards/${copy.id}`, 'PUT', {
    snapshot: {
      title: original.title,
      grid: { '9,9': '#fedcba' },
      rules: original.rules,
      rulesLocked: true,
    },
    revision: 1,
  });
  assert.equal(newer.status, 200);
  await panel.getByRole('button', { name: 'Delete Browser original', exact: true }).click();
  await panel.getByRole('button', { name: 'Confirm account board deletion', exact: true }).click();
  await panel.getByRole('alert').filter({ hasText: 'Another save changed' }).waitFor();
  assert.deepEqual((await api(page, `/api/boards/${copy.id}`)).body, newer.body);
  await list();
  await panel.getByRole('button', { name: 'Load Browser original', exact: true }).click();
  await panel.getByRole('button', { name: 'Replace editor with account board' }).click();
  await panel.getByRole('status').filter({ hasText: 'loaded into the editor' }).waitFor();
  await panel.getByRole('button', { name: 'Delete Browser original', exact: true }).click();
  await panel.getByText(/revision 2.*from account/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: join(evidence, 'board-management-mobile-confirm.png'),
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await panel.getByRole('button', { name: 'Confirm account board deletion', exact: true }).click();
  await panel.getByRole('status').filter({ hasText: 'Account board deleted.' }).waitFor();
  await panel.getByRole('heading', { name: 'Browser original', exact: true }).waitFor();
  assert.equal(await panel.getByRole('button', { name: /Save again/ }).count(), 0);
  assert.equal((await api(page, `/api/boards/${copy.id}`)).status, 404);
  assert.equal((await api(page, `/api/boards/${copy.id}`, 'DELETE', { revision: 2 })).status, 200);
  await preserved();
  // Re-select the identical source after deletion: no resurrection or overwrite.
  await panel.getByRole('button', { name: 'Choose browser boards' }).click();
  await panel.getByRole('checkbox', { name: 'Browser original', exact: true }).check();
  await panel.getByRole('button', { name: 'Review selected copies / retry' }).click();
  await panel.getByRole('button', { name: 'Confirm copy to this account' }).click();
  await panel.getByRole('alert').filter({ hasText: 'was not recreated' }).waitFor();
  await page.screenshot({
    path: join(evidence, 'board-management-desktop-results.png'),
    fullPage: true,
  });
  await preserved();
  pass(
    'Selected local copies required destination confirmation; a real committed/lost response retried only the unfinished item without duplicates. Confirmed revision-checked deletion preserved editor/local originals, rejected stale revisions and prevented deleted-import resurrection; desktop/mobile remained usable.',
  );
}
