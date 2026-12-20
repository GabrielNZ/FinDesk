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
const { StorageClient } = require('../../out/desktop/storage/client.js');
const { validateRequest } = require('../../out/desktop/storage/contracts.js');
const { planCommitmentEdit } = require('../../out/application/commitment-editing.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-edit-commitment-'));
  const closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-edit-commitment-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return { root, close: (operation) => closers.unshift(operation) };
}
const creation = () => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  dueOn: '2026-10-22',
  amountMinor: 15000,
  name: 'Consulta',
  destination: 'Destino fictício',
  categoryId: 'casa',
});
const edit = (draft, changes = {}) => ({
  ...creation(),
  commitmentId: draft.commitmentId,
  expectedToken: draft.token,
  amountMinor: 18000,
  dueOn: '2026-12-04',
  ...changes,
});

test('F10c: corrige avulso preservando identidade, origem, caixa e demais fatos; repetições não revertem edições', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const request = creation();
  const created = store.createCommitment(request);
  const original = created.snapshot.facts.commitments.at(-1);
  const draft = store.getCommitmentEdit(created.commitmentId);
  const input = edit(draft, { categoryId: null, destination: null, name: 'Consulta corrigida' });
  const updated = store.editCommitment(input);
  const item = updated.snapshot.facts.commitments.find((row) => row.id === created.commitmentId);
  assert.deepEqual(item.origin, original.origin);
  assert.equal(item.amount.minorUnits, 18000);
  assert.equal(item.dueOn, '2026-12-04');
  assert.equal(item.categoryId, null);
  assert.equal(item.destination, null);
  assert.deepEqual(
    { ...updated.snapshot.facts, commitments: null },
    { ...created.snapshot.facts, commitments: null },
  );
  assert.deepEqual(
    updated.snapshot.facts.commitments.filter((row) => row.id !== item.id),
    created.snapshot.facts.commitments.filter((row) => row.id !== item.id),
  );
  const newer = edit(store.getCommitmentEdit(item.id), { amountMinor: 21000 });
  store.editCommitment(newer);
  assert.equal(
    store.editCommitment(input).snapshot.facts.commitments.at(-1).amount.minorUnits,
    21000,
  );
  assert.equal(
    store.createCommitment(request).snapshot.facts.commitments.at(-1).amount.minorUnits,
    21000,
  );
  assert.throws(() => store.editCommitment({ ...input, name: 'Outro' }));
  assert.throws(() => store.createCommitment({ ...request, amountMinor: 1 }));
  assert.throws(
    () => store.editCommitment(edit(draft)),
    (error) => error.code === 'conflict',
  );
  // Voltar aos valores iniciais também não torna válido o token anterior (ABA).
  store.editCommitment(
    edit(store.getCommitmentEdit(item.id), { ...request, requestId: randomUUID() }),
  );
  assert.throws(
    () => store.editCommitment(edit(draft)),
    (error) => error.code === 'conflict',
  );
  store.close();
  store = new DemoStore(root);
  assert.equal(store.createCommitment(request).commitmentId, item.id);
  assert.equal(store.readDemo().facts.commitments.filter((row) => row.id === item.id).length, 1);
});

test('F10c: valida elegibilidade, moeda, campos e IPC, sem escrita parcial', async (t) => {
  const { root, close } = await temporary(t);
  const store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(creation());
  const draft = store.getCommitmentEdit(made.commitmentId);
  const before = JSON.stringify(store.readDemo());
  const usd = made.snapshot.facts.accounts.find((a) => a.openingBalance.currency === 'USD').id;
  for (const changes of [
    { amountMinor: 0 },
    { amountMinor: -1 },
    { amountMinor: 1.5 },
    { amountMinor: Number.MAX_SAFE_INTEGER + 1 },
    { accountId: usd },
    { categoryId: 'unknown' },
    { accountId: 'unknown' },
    { dueOn: '2026-02-30' },
    { name: '' },
    { extra: true },
    { expectedToken: 'invalid' },
    { commitmentId: randomUUID() },
  ]) {
    assert.throws(() => store.editCommitment(edit(draft, changes)));
  }
  const original = made.snapshot.facts.commitments.at(-1);
  for (const changes of [
    { paymentMovementId: 'mov-energia' },
    { seriesId: 'series-energy-demo' },
    { origin: { ...original.origin, kind: 'file' } },
  ]) {
    const snapshot = {
      ...made.snapshot,
      facts: {
        ...made.snapshot.facts,
        commitments: made.snapshot.facts.commitments.map((item) =>
          item.id === original.id ? { ...item, ...changes } : item,
        ),
      },
    };
    assert.throws(() => planCommitmentEdit(snapshot, store.readCategories(), edit(draft)));
  }
  for (const payload of [edit(draft, { extra: true }), edit(draft, { amountMinor: 0 })])
    assert.throws(() => validateRequest({ id: 1, operation: 'edit-commitment', payload }));
  assert.throws(() =>
    validateRequest({ id: 1, operation: 'read-commitment-edit', payload: 'invalid' }),
  );
  assert.equal(JSON.stringify(store.readDemo()), before);
});

test('F10c: rollback inclui recibos; troca entre contas da mesma moeda e datas anteriores à abertura', async (t) => {
  const { root, close } = await temporary(t);
  const store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(creation());
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const snapshot = store.readDemo();
  snapshot.facts.accounts.push({
    ...snapshot.facts.accounts[0],
    id: 'other-brl',
    name: 'Outra conta fictícia',
  });
  db.prepare('UPDATE demo_state SET payload = ?').run(JSON.stringify(snapshot));
  const draft = store.getCommitmentEdit(made.commitmentId);
  const input = edit(draft, { accountId: 'other-brl', dueOn: '2026-01-01' });
  db.exec(
    "CREATE TRIGGER fail_commitment_receipt BEFORE INSERT ON commitment_edits BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.editCommitment(input));
  assert.deepEqual(store.readDemo(), snapshot);
  assert.equal(db.prepare('SELECT count(*) AS n FROM commitment_edits').get().n, 0);
  db.exec('DROP TRIGGER fail_commitment_receipt');
  const updated = store.editCommitment(input);
  assert.equal(updated.snapshot.facts.commitments.at(-1).accountId, 'other-brl');
  assert.equal(updated.snapshot.facts.commitments.at(-1).dueOn, '2026-01-01');
  assert.deepEqual(updated.snapshot.facts.movements, snapshot.facts.movements);
});

test('F10c: migra esquema 6 sem regravar fatos; primeiro edit guarda pedido antigo e restauração preserva preferências', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const input = creation();
  const made = store.createCommitment(input);
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  const before = store.readDemo();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; DROP TABLE commitment_series_changes; DROP TABLE commitment_series_requests; DROP TABLE commitment_payment_changes; DROP TABLE commitment_payments; DROP TABLE commitment_requests; DROP TABLE commitment_edits; PRAGMA user_version = 6',
  );
  db.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), before);
  store.editCommitment(edit(store.getCommitmentEdit(made.commitmentId)));
  assert.equal(
    store.createCommitment(input).snapshot.facts.commitments.at(-1).amount.minorUnits,
    18000,
  );
  store.restoreDemo();
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
  assert.equal(
    store.createCommitment(input).snapshot.facts.commitments.at(-1).amount.minorUnits,
    15000,
  );
});

test('F10c: worker recebe contratos próprios e devolve conflito sem substituir dados', async (t) => {
  const { root, close } = await temporary(t);
  const client = new StorageClient(root);
  close(() => client.close());
  const made = await client.createCommitment(creation());
  assert.equal(made.ok, true);
  const draft = await client.getCommitmentEdit(made.value.commitmentId);
  assert.equal(draft.ok, true);
  assert.equal((await client.editCommitment(edit(draft.value))).ok, true);
  assert.equal((await client.editCommitment(edit(draft.value))).error.code, 'conflict');
  assert.equal(
    (await client.editCommitment(edit(draft.value, { extra: true }))).error.code,
    'invalid-request',
  );
});
