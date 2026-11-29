import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { DemoStore } = require('../../out/desktop/storage/store.js');
const { commitments } = require('../../out/application/commitments.js');
const { validateRequest } = require('../../out/desktop/storage/contracts.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-create-commitment-'));
  t.after(async () => {
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-create-commitment-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return root;
}
const input = (changes = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  dueOn: '2026-11-05',
  amountMinor: 4200,
  name: 'Consulta',
  destination: 'Clínica fictícia',
  categoryId: 'casa',
  ...changes,
});

test('F10b: cria obrigação local idempotente sem movimento ou saldo novo', async (t) => {
  const root = await temporary(t);
  let store = new DemoStore(root);
  const before = store.readDemo();
  const request = input();
  const created = store.createCommitment(request);
  assert.equal(created.snapshot.facts.commitments.length, before.facts.commitments.length + 1);
  assert.deepEqual(created.snapshot.facts.movements, before.facts.movements);
  assert.equal(created.snapshot.facts.commitments.at(-1).amount.minorUnits, 4200);
  assert.equal(created.snapshot.facts.commitments.at(-1).categoryId, 'casa');
  assert.equal(
    commitments(created.snapshot, 'demo-a', {
      start: '2026-11-01',
      end: '2026-11-30',
    }).periodRows.some((row) => row.id === `bill:${created.commitmentId}`),
    true,
  );
  assert.equal(store.createCommitment(request).commitmentId, created.commitmentId);
  const past = store.createCommitment(input({ dueOn: '2026-01-05' }));
  assert.equal(
    commitments(past.snapshot, 'demo-a', {
      start: '2026-01-01',
      end: '2026-01-31',
    }).periodRows.find((row) => row.id === `bill:${past.commitmentId}`)?.status,
    'overdue',
  );
  assert.throws(() => store.createCommitment({ ...request, amountMinor: 4300 }), /inválida/i);
  store.close();
  store = new DemoStore(root);
  assert.equal(
    store.readDemo().facts.commitments.filter((row) => row.id === created.commitmentId).length,
    1,
  );
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  const restored = store.restoreDemo();
  assert.equal(
    restored.facts.commitments.some((row) => row.id === created.commitmentId),
    false,
  );
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
  store.close();
});

test('F10b: recusa dados inválidos e reverte falha de escrita sem criar compromisso', async (t) => {
  const root = await temporary(t);
  const store = new DemoStore(root);
  const before = JSON.stringify(store.readDemo());
  for (const request of [
    input({ amountMinor: 0 }),
    input({ accountId: 'unknown' }),
    input({ categoryId: 'unknown' }),
    input({ dueOn: '2026-02-30' }),
    input({ extra: true }),
  ])
    assert.throws(() => store.createCommitment(request));
  assert.throws(() =>
    validateRequest({ id: 1, operation: 'create-commitment', payload: input({ extra: true }) }),
  );
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'create-commitment',
      payload: input({ requestId: 'invalid' }),
    }),
  );
  assert.equal(JSON.stringify(store.readDemo()), before);
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    "CREATE TRIGGER fail_create_commitment BEFORE UPDATE ON demo_state BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.createCommitment(input()));
  db.exec('DROP TRIGGER fail_create_commitment');
  db.close();
  assert.equal(JSON.stringify(store.readDemo()), before);
  store.close();
});
