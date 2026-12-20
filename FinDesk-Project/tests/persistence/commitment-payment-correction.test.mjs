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
const { accountBalanceAt } = require('../../out/domain/finance.js');
const { commitments } = require('../../out/application/commitments.js');
const {
  planCommitmentPaymentCorrection,
} = require('../../out/application/commitment-payment-correction.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-correct-payment-'));
  const closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-correct-payment-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return { root, close: (operation) => closers.unshift(operation) };
}
const bill = (changes = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  name: 'Consulta fictícia',
  amountMinor: 15000,
  dueOn: '2026-10-20',
  destination: null,
  categoryId: 'casa',
  ...changes,
});
const expense = (changes = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  on: '2026-10-21',
  amountMinor: 15000,
  description: 'Saída fictícia',
  merchant: { mode: 'none' },
  classification: { mode: 'manual', categoryId: null },
  ...changes,
});
const payment = (draft, movementId = null) => ({
  requestId: randomUUID(),
  commitmentId: draft.commitmentId,
  expectedToken: draft.token,
  payment: movementId
    ? { mode: 'existing', movementId }
    : { mode: 'new', on: '2026-10-22', categoryId: 'casa' },
});
const correction = (draft, movementId = null) => ({
  requestId: randomUUID(),
  commitmentId: draft.commitmentId,
  expectedToken: draft.token,
  correction: movementId ? { mode: 'replace', movementId } : { mode: 'unlink' },
});
const fact = (snapshot, id) => snapshot.facts.commitments.find((row) => row.id === id);
function scenario(store, billChanges = {}) {
  const a = store.createExpense(expense()),
    b = store.createExpense(expense({ on: '2026-10-23', description: 'Outra saída' }));
  const creation = bill(billChanges),
    made = store.createCommitment(creation);
  const request = payment(store.getCommitmentPayment(made.commitmentId), a.movementId);
  store.registerCommitmentPayment(request);
  return { a, b, creation, made, request };
}

test('F10e: troca diretamente, preservando despesas, caixa, categorias, origem e vencimento', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const { a, b, made } = scenario(store);
  const before = store.readDemo(),
    categories = store.readCategories();
  const draft = store.getCommitmentPaymentCorrection(made.commitmentId);
  assert.equal(draft.currentMovementId, a.movementId);
  assert.equal(draft.candidateIds.includes(a.movementId), false);
  assert.ok(draft.candidateIds.includes(b.movementId));
  const result = store.correctCommitmentPayment(correction(draft, b.movementId));
  assert.equal(result.movementId, b.movementId);
  assert.equal(result.replayed, false);
  assert.deepEqual(result.snapshot.facts.movements, before.facts.movements);
  assert.deepEqual(result.categories, categories);
  assert.deepEqual(fact(result.snapshot, made.commitmentId), {
    ...fact(before, made.commitmentId),
    paymentMovementId: b.movementId,
  });
  assert.deepEqual(
    { ...result.snapshot.facts, commitments: null },
    { ...before.facts, commitments: null },
  );
  assert.deepEqual(
    accountBalanceAt(result.snapshot.facts, 'demo-a', before.asOf),
    accountBalanceAt(before.facts, 'demo-a', before.asOf),
  );
  const row = commitments(
    result.snapshot,
    'demo-a',
    { start: '2026-10-01', end: '2026-10-31' },
    'paid',
  ).rows.find((row) => row.id === `bill:${made.commitmentId}`);
  assert.equal(row.payment.on, '2026-10-23');
  assert.equal(row.dueOn, '2026-10-20');
});

test('F10e: remove sem apagar débito criado pela F10d, restaura pendência e permite pagar/reusar saída', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(bill({ dueOn: '2026-09-20' }));
  const registered = payment(store.getCommitmentPayment(made.commitmentId));
  const paid = store.registerCommitmentPayment(registered),
    before = store.readDemo();
  const unlink = correction(store.getCommitmentPaymentCorrection(made.commitmentId));
  const result = store.correctCommitmentPayment(unlink);
  assert.equal(result.movementId, null);
  assert.deepEqual(result.snapshot.facts.movements, before.facts.movements);
  assert.equal(
    commitments(result.snapshot, 'demo-a', {
      start: '2026-10-01',
      end: '2026-10-31',
    }).previous.some((row) => row.id === `bill:${made.commitmentId}`),
    true,
  );
  const replay = store.registerCommitmentPayment(registered);
  assert.equal(replay.movementId, null);
  assert.equal(replay.replayed, true);
  const another = store.createCommitment(bill());
  store.registerCommitmentPayment(
    payment(store.getCommitmentPayment(another.commitmentId), paid.movementId),
  );
  assert.equal(
    store.getCommitmentPayment(made.commitmentId).candidateIds.includes(paid.movementId),
    false,
  );
  const next = store.createExpense(expense());
  store.registerCommitmentPayment(
    payment(store.getCommitmentPayment(made.commitmentId), next.movementId),
  );
  assert.equal(store.correctCommitmentPayment(unlink).movementId, next.movementId);
  assert.equal(store.registerCommitmentPayment(registered).movementId, next.movementId);
});

test('F10e: recibos antigos refletem estado atual mesmo depois de excluir despesa liberada; não reaplicam troca', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const { a, b, made, request, creation } = scenario(store);
  const replace = correction(store.getCommitmentPaymentCorrection(made.commitmentId), b.movementId);
  store.correctCommitmentPayment(replace);
  const removed = correction(store.getCommitmentPaymentCorrection(made.commitmentId));
  store.correctCommitmentPayment(removed);
  for (const id of [a.movementId, b.movementId])
    store.deleteExpense({
      requestId: randomUUID(),
      movementId: id,
      expectedToken: store.getExpenseEdit(id).token,
    });
  const before = store.readDemo();
  for (const result of [
    store.registerCommitmentPayment(request),
    store.correctCommitmentPayment(replace),
    store.correctCommitmentPayment(removed),
  ]) {
    assert.equal(result.movementId, null);
    assert.equal(result.replayed, true);
    assert.deepEqual(result.snapshot, before);
  }
  assert.equal(
    fact(store.createCommitment(creation).snapshot, made.commitmentId).paymentMovementId,
    null,
  );
  assert.throws(() =>
    store.correctCommitmentPayment({
      ...removed,
      correction: { mode: 'replace', movementId: a.movementId },
    }),
  );
});

test('F10e: ciclos A→B→A e pagar→remover invalidam formulários antigos de compromisso e despesa', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const a = store.createExpense(expense()),
    b = store.createExpense(expense({ on: '2026-10-23' }));
  const made = store.createCommitment(bill()),
    originalEdit = store.getCommitmentEdit(made.commitmentId),
    originalPayment = store.getCommitmentPayment(made.commitmentId),
    originalExpense = store.getExpenseEdit(a.movementId);
  store.registerCommitmentPayment(payment(originalPayment, a.movementId));
  const originalCorrection = store.getCommitmentPaymentCorrection(made.commitmentId);
  store.correctCommitmentPayment(correction(originalCorrection, b.movementId));
  store.correctCommitmentPayment(
    correction(store.getCommitmentPaymentCorrection(made.commitmentId), a.movementId),
  );
  assert.throws(
    () => store.correctCommitmentPayment(correction(originalCorrection)),
    (e) => e.code === 'payment-conflict',
  );
  store.correctCommitmentPayment(
    correction(store.getCommitmentPaymentCorrection(made.commitmentId)),
  );
  assert.throws(
    () => store.registerCommitmentPayment(payment(originalPayment, a.movementId)),
    (e) => e.code === 'payment-conflict',
  );
  assert.throws(() =>
    store.editCommitment({
      ...bill(),
      commitmentId: made.commitmentId,
      expectedToken: originalEdit.token,
    }),
  );
  assert.throws(() =>
    store.editExpense({
      ...expense(),
      movementId: a.movementId,
      expectedToken: originalExpense.token,
      classification: { mode: 'keep' },
    }),
  );
  store.editExpense({
    ...expense(),
    movementId: a.movementId,
    expectedToken: store.getExpenseEdit(a.movementId).token,
    amountMinor: 16000,
    classification: { mode: 'keep' },
  });
});

test('F10e: candidatos revalidados, contratos fechados e itens fora do alcance não gravam', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const { a, b, made } = scenario(store);
  const wrongAccount = store.createExpense(expense({ accountId: 'demo-b' }));
  const usd = store.createExpense(expense({ accountId: 'demo-u' }));
  const smaller = store.createExpense(expense({ amountMinor: 14999 }));
  const other = store.createCommitment(bill());
  store.registerCommitmentPayment(
    payment(store.getCommitmentPayment(other.commitmentId), b.movementId),
  );
  const draft = store.getCommitmentPaymentCorrection(made.commitmentId),
    before = store.readDemo();
  for (const id of [
    a.movementId,
    b.movementId,
    wrongAccount.movementId,
    usd.movementId,
    smaller.movementId,
    'unknown',
  ])
    assert.throws(() => store.correctCommitmentPayment(correction(draft, id)));
  for (const changes of [
    { extra: true },
    { expectedToken: 'invalid' },
    { correction: { mode: 'unlink', deleteExpense: true } },
    { correction: { mode: 'replace', movementId: '' } },
  ])
    assert.throws(() => store.correctCommitmentPayment({ ...correction(draft), ...changes }));
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'correct-commitment-payment',
      payload: { ...correction(draft), extra: true },
    }),
  );
  const original = fact(before, made.commitmentId);
  for (const changes of [
    { seriesId: 'series-energy-demo' },
    { origin: { ...original.origin, kind: 'file' } },
    { amount: null },
    { paymentMovementId: null },
  ]) {
    const snapshot = {
      ...before,
      facts: {
        ...before.facts,
        commitments: before.facts.commitments.map((row) =>
          row.id === original.id ? { ...row, ...changes } : row,
        ),
      },
    };
    assert.throws(() => planCommitmentPaymentCorrection(snapshot, correction(draft)));
  }
  assert.deepEqual(store.readDemo(), before);
});

test('F10e: concorrência na despesa/candidato e falha no recibo revertem a correção integralmente', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const { b, made } = scenario(store);
  const stale = store.getCommitmentPaymentCorrection(made.commitmentId);
  store.classifyMovement({ movementId: b.movementId, categoryId: 'casa' });
  assert.throws(
    () => store.correctCommitmentPayment(correction(stale, b.movementId)),
    (e) => e.code === 'payment-conflict',
  );
  const draft = store.getCommitmentPaymentCorrection(made.commitmentId),
    input = correction(draft, b.movementId);
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const bytes = () =>
    JSON.stringify(
      [
        'demo_state',
        'category_state',
        'category_rules',
        'commitment_payments',
        'commitment_payment_changes',
      ].map((table) => db.prepare(`SELECT * FROM ${table}`).all()),
    );
  const before = bytes();
  db.exec(
    "CREATE TRIGGER fail_correction BEFORE INSERT ON commitment_payment_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.correctCommitmentPayment(input));
  assert.equal(bytes(), before);
  db.exec('DROP TRIGGER fail_correction');
  assert.equal(store.correctCommitmentPayment(input).movementId, b.movementId);
  assert.equal(db.prepare('SELECT count(*) AS n FROM commitment_payment_changes').get().n, 1);
});

function downgradeTo8(db) {
  db.exec(`DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; DROP TABLE commitment_series_changes; DROP TABLE commitment_series_requests; DROP TABLE commitment_payment_changes;
    ALTER TABLE commitment_payments RENAME TO source_payments;
    CREATE TABLE commitment_payments (request_id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL UNIQUE, movement_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL CHECK (json_valid(payload))) STRICT;
    INSERT INTO commitment_payments SELECT * FROM source_payments;
    DROP TABLE source_payments;
    PRAGMA user_version = 8;`);
}
test('F10e: migração 8→9 preserva recibos/fatos e reabertura/restauração preservam preferências', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const { made, request } = scenario(store);
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  const before = store.readDemo();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  const oldReceipts = db.prepare('SELECT * FROM commitment_payments ORDER BY request_id').all();
  downgradeTo8(db);
  db.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), before);
  assert.equal(store.info().schemaVersion, 14);
  const check = new DatabaseSync(join(root, 'demo.sqlite'));
  assert.deepEqual(
    check.prepare('SELECT * FROM commitment_payments ORDER BY request_id').all(),
    oldReceipts,
  );
  check.close();
  const input = correction(store.getCommitmentPaymentCorrection(made.commitmentId));
  store.correctCommitmentPayment(input);
  store.close();
  store = new DemoStore(root);
  assert.equal(store.registerCommitmentPayment(request).movementId, null);
  assert.equal(store.correctCommitmentPayment(input).replayed, true);
  store.restoreDemo();
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
  const reset = new DatabaseSync(join(root, 'demo.sqlite'));
  assert.equal(reset.prepare('SELECT count(*) AS n FROM commitment_payment_changes').get().n, 0);
  assert.equal(reset.prepare('SELECT count(*) AS n FROM commitment_payments').get().n, 0);
  reset.close();
});

test('F10e: migração com recibo inválido reverte schema/dados sem apagar a origem', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  scenario(store);
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  downgradeTo8(db);
  db.exec(
    "PRAGMA ignore_check_constraints = ON; UPDATE commitment_payments SET payload = 'invalid'; PRAGMA ignore_check_constraints = OFF",
  );
  assert.throws(() => new DemoStore(root));
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 8);
  assert.equal(db.prepare('SELECT payload FROM commitment_payments').get().payload, 'invalid');
  assert.equal(
    db
      .prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='commitment_payment_changes'")
      .get().n,
    0,
  );
});

test('F10e: worker valida correção e pedido repetido retorna vínculo atual sem reaplicá-lo', async (t) => {
  const { root, close } = await temporary(t),
    client = new StorageClient(root);
  close(() => client.close());
  const made = await client.createCommitment(bill());
  assert.equal(made.ok, true);
  const draft = await client.getCommitmentPayment(made.value.commitmentId);
  const paid = await client.registerCommitmentPayment(payment(draft.value));
  assert.equal(paid.ok, true);
  const correcting = await client.getCommitmentPaymentCorrection(made.value.commitmentId);
  assert.equal(correcting.ok, true);
  const input = correction(correcting.value),
    result = await client.correctCommitmentPayment(input);
  assert.equal(result.ok, true);
  assert.equal(result.value.movementId, null);
  assert.equal((await client.correctCommitmentPayment(input)).value.replayed, true);
  assert.equal(
    (await client.correctCommitmentPayment({ ...input, path: 'invalid' })).error.code,
    'invalid-request',
  );
});
