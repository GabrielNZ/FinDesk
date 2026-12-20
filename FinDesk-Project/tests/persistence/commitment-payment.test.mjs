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
const { planCommitmentPayment } = require('../../out/application/commitment-payment.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-payment-commitment-'));
  const closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-payment-commitment-')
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
  destination: 'Destino fictício',
  categoryId: 'casa',
  ...changes,
});
const expense = (changes = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  on: '2026-10-22',
  amountMinor: 15000,
  description: 'Despesa registrada',
  merchant: { mode: 'none' },
  classification: { mode: 'manual', categoryId: 'casa' },
  ...changes,
});
const payment = (draft, choice = { mode: 'new', on: '2026-10-22', categoryId: 'casa' }) => ({
  requestId: randomUUID(),
  commitmentId: draft.commitmentId,
  expectedToken: draft.token,
  payment: choice,
});
const balance = (snapshot, accountId = 'demo-a') =>
  accountBalanceAt(snapshot.facts, accountId, snapshot.asOf).minorUnits;
const fact = (snapshot, id) => snapshot.facts.commitments.find((row) => row.id === id);

test('F10d: vincula saída existente sem novo gasto/saldo, preservando vencimento, origem e classificação', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const madeExpense = store.createExpense(expense());
  const made = store.createCommitment(bill({ dueOn: '2026-09-20' }));
  const before = store.readDemo(),
    categories = store.readCategories();
  const draft = store.getCommitmentPayment(made.commitmentId);
  assert.ok(draft.candidateIds.includes(madeExpense.movementId));
  const input = payment(draft, { mode: 'existing', movementId: madeExpense.movementId });
  const paid = store.registerCommitmentPayment(input);
  assert.deepEqual(paid.snapshot.facts.movements, before.facts.movements);
  assert.deepEqual(paid.categories, categories);
  assert.equal(balance(paid.snapshot), balance(before));
  assert.deepEqual(fact(paid.snapshot, made.commitmentId), {
    ...fact(before, made.commitmentId),
    paymentMovementId: madeExpense.movementId,
  });
  const query = commitments(paid.snapshot, 'demo-a', { start: '2026-10-01', end: '2026-10-31' });
  assert.equal(
    query.previous.some((row) => row.id === `bill:${made.commitmentId}`),
    false,
  );
  assert.deepEqual(store.registerCommitmentPayment(input).snapshot, paid.snapshot);
});

test('F10d: saída nova é integral, categorizada e debitada uma vez em BRL/USD; não duplica obrigação como consumo', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  for (const [accountId, currency] of [
    ['demo-a', 'BRL'],
    ['demo-u', 'USD'],
  ]) {
    const made = store.createCommitment(
      bill({ accountId, dueOn: '2026-11-05', amountMinor: 1234 }),
    );
    const before = store.readDemo();
    const input = payment(store.getCommitmentPayment(made.commitmentId), {
      mode: 'new',
      on: '2026-10-24',
      categoryId: null,
    });
    const paid = store.registerCommitmentPayment(input);
    const movement = paid.snapshot.facts.movements.find((row) => row.id === paid.movementId);
    assert.equal(paid.snapshot.facts.movements.length, before.facts.movements.length + 1);
    assert.deepEqual(movement.delta, { minorUnits: -1234, currency });
    assert.equal(balance(paid.snapshot, accountId), balance(before, accountId) - 1234);
    assert.equal(
      balance(store.registerCommitmentPayment(input).snapshot, accountId),
      balance(before, accountId) - 1234,
    );
    assert.equal(
      paid.categories.classifications.find((row) => row.movementId === movement.id).categoryId,
      null,
    );
    const otherFacts = (snapshot) => ({ ...snapshot.facts, commitments: null, movements: null });
    assert.deepEqual(otherFacts(paid.snapshot), otherFacts(before));
    assert.deepEqual(
      paid.snapshot.facts.movements.filter((row) => row.id !== movement.id),
      before.facts.movements,
    );
    const rows = commitments(
      paid.snapshot,
      accountId,
      { start: '2026-11-01', end: '2026-11-30' },
      'paid',
    ).rows;
    assert.equal(rows.find((row) => row.id === `bill:${made.commitmentId}`).dueOn, '2026-11-05');
  }
});

test('F10d: pedidos antigos de cadastro/edição/pagamento não revertem estado pago; protege despesas vinculadas', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const creation = bill(),
    made = store.createCommitment(creation);
  const editDraft = store.getCommitmentEdit(made.commitmentId);
  const edit = {
    ...creation,
    requestId: randomUUID(),
    commitmentId: made.commitmentId,
    expectedToken: editDraft.token,
    name: 'Nome corrigido',
  };
  store.editCommitment(edit);
  const candidate = store.createExpense(expense());
  const staleExpense = store.getExpenseEdit(candidate.movementId);
  const input = payment(store.getCommitmentPayment(made.commitmentId), {
    mode: 'existing',
    movementId: candidate.movementId,
  });
  store.registerCommitmentPayment(input);
  assert.equal(
    fact(store.createCommitment(creation).snapshot, made.commitmentId).paymentMovementId,
    candidate.movementId,
  );
  assert.equal(
    fact(store.editCommitment(edit).snapshot, made.commitmentId).paymentMovementId,
    candidate.movementId,
  );
  assert.throws(() => store.getCommitmentEdit(made.commitmentId));
  assert.throws(
    () => store.registerCommitmentPayment({ ...input, requestId: randomUUID() }),
    (error) => error.code === 'payment-conflict',
  );
  assert.throws(() =>
    store.registerCommitmentPayment({
      ...input,
      payment: { mode: 'new', on: '2026-10-22', categoryId: null },
    }),
  );
  const change = (draft, changes = {}) => ({
    ...expense(),
    movementId: candidate.movementId,
    expectedToken: draft.token,
    classification: { mode: 'keep' },
    ...changes,
  });
  assert.throws(() => store.editExpense(change(staleExpense)));
  const current = store.getExpenseEdit(candidate.movementId);
  assert.throws(() =>
    store.deleteExpense({
      requestId: randomUUID(),
      movementId: candidate.movementId,
      expectedToken: current.token,
    }),
  );
  assert.throws(() => store.editExpense(change(current, { amountMinor: 16000 })));
  assert.throws(() => store.editExpense(change(current, { accountId: 'demo-b' })));
  store.editExpense(change(current, { description: 'Descrição corrigida', on: '2026-10-23' }));
  assert.equal(
    store
      .registerCommitmentPayment(input)
      .snapshot.facts.movements.find((row) => row.id === candidate.movementId).on,
    '2026-10-23',
  );
  const another = store.createCommitment(bill());
  assert.equal(
    store.getCommitmentPayment(another.commitmentId).candidateIds.includes(candidate.movementId),
    false,
  );
});

test('F10d: token detecta mudanças de obrigação, classificação e consumo/edição de candidato por outra janela', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(bill());
  const first = store.createExpense(expense());
  const draft = store.getCommitmentPayment(made.commitmentId);
  store.classifyMovement({ movementId: first.movementId, categoryId: null });
  assert.throws(
    () => store.registerCommitmentPayment(payment(draft)),
    (error) => error.code === 'payment-conflict',
  );
  const afterCategory = store.getCommitmentPayment(made.commitmentId);
  const edit = store.getExpenseEdit(first.movementId);
  store.editExpense({
    ...expense(),
    movementId: first.movementId,
    expectedToken: edit.token,
    classification: { mode: 'keep' },
    amountMinor: 14000,
  });
  assert.throws(
    () => store.registerCommitmentPayment(payment(afterCategory)),
    (error) => error.code === 'payment-conflict',
  );
  const second = store.createExpense(expense());
  const a = store.getCommitmentPayment(made.commitmentId);
  const other = store.createCommitment(bill());
  const current = store.getCommitmentPayment(other.commitmentId);
  store.registerCommitmentPayment(
    payment(current, { mode: 'existing', movementId: second.movementId }),
  );
  assert.throws(
    () => store.registerCommitmentPayment(payment(a)),
    (error) => error.code === 'payment-conflict',
  );
  const fresh = store.getCommitmentPayment(made.commitmentId),
    editBill = store.getCommitmentEdit(made.commitmentId);
  store.editCommitment({
    ...bill(),
    commitmentId: made.commitmentId,
    expectedToken: editBill.token,
    amountMinor: 16000,
  });
  assert.throws(
    () => store.registerCommitmentPayment(payment(fresh)),
    (error) => error.code === 'payment-conflict',
  );
});

test('F10d: contrato fechado, origens, datas e moedas incompatíveis não gravam nem marcam pagamento', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(bill());
  const draft = store.getCommitmentPayment(made.commitmentId),
    before = JSON.stringify(store.readDemo());
  const opening = draft.snapshot.facts.accounts.find((row) => row.id === 'demo-a').openingOn;
  for (const choice of [
    { mode: 'new', on: opening, categoryId: null },
    { mode: 'new', on: '2026-10-30', categoryId: null },
    { mode: 'new', on: '2026-02-30', categoryId: null },
    { mode: 'new', on: '2026-10-22', categoryId: 'unknown' },
    { mode: 'existing', movementId: 'mov-energia' },
    { mode: 'existing', movementId: 'unknown' },
    { mode: 'new', on: '2026-10-22', categoryId: null, amountMinor: 1 },
  ])
    assert.throws(() => store.registerCommitmentPayment(payment(draft, choice)));
  assert.throws(() => store.registerCommitmentPayment({ ...payment(draft), extra: true }));
  assert.throws(() =>
    store.registerCommitmentPayment({ ...payment(draft), expectedToken: 'invalid' }),
  );
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'register-commitment-payment',
      payload: { ...payment(draft), extra: true },
    }),
  );
  const original = fact(draft.snapshot, made.commitmentId);
  for (const changes of [
    { origin: { ...original.origin, kind: 'file' } },
    { seriesId: 'series-energy-demo' },
    { paymentMovementId: 'mov-energia' },
    { amount: null },
    { amount: { minorUnits: 0, currency: 'BRL' } },
  ]) {
    const snapshot = {
      ...draft.snapshot,
      facts: {
        ...draft.snapshot.facts,
        commitments: draft.snapshot.facts.commitments.map((row) =>
          row.id === original.id ? { ...row, ...changes } : row,
        ),
      },
    };
    assert.throws(() =>
      planCommitmentPayment(
        snapshot,
        draft.categories,
        draft.merchants,
        payment(draft),
        randomUUID(),
        randomUUID(),
      ),
    );
  }
  assert.equal(JSON.stringify(store.readDemo()), before);
});

test('F10d: falha depois de gravar débito/classificação/recibo reverte tudo e permite repetir uma vez', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitment(bill());
  const input = payment(store.getCommitmentPayment(made.commitmentId));
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const bytes = () =>
    JSON.stringify(
      [
        'demo_state',
        'category_state',
        'category_rules',
        'expense_requests',
        'commitment_payments',
      ].map((table) => db.prepare(`SELECT * FROM ${table}`).all()),
    );
  const before = bytes();
  db.exec(
    "CREATE TRIGGER fail_payment BEFORE INSERT ON commitment_payments BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.registerCommitmentPayment(input));
  assert.equal(bytes(), before);
  db.exec('DROP TRIGGER fail_payment');
  const paid = store.registerCommitmentPayment(input);
  assert.equal(db.prepare('SELECT count(*) AS n FROM commitment_payments').get().n, 1);
  assert.equal(store.registerCommitmentPayment(input).movementId, paid.movementId);
});

test('F10d: migra 7→8, reabre pagamento e restaura só demo com recibos e preferências preservados', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const creation = bill(),
    made = store.createCommitment(creation),
    before = store.readDemo();
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; DROP TABLE commitment_series_changes; DROP TABLE commitment_series_requests; DROP TABLE commitment_payment_changes; DROP TABLE commitment_payments; PRAGMA user_version = 7',
  );
  db.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), before);
  assert.equal(store.info().schemaVersion, 14);
  const input = payment(store.getCommitmentPayment(made.commitmentId));
  const paid = store.registerCommitmentPayment(input);
  store.close();
  store = new DemoStore(root);
  assert.equal(store.registerCommitmentPayment(input).movementId, paid.movementId);
  assert.equal(fact(store.readDemo(), made.commitmentId).paymentMovementId, paid.movementId);
  const facts = store.restoreDemo().facts;
  assert.equal(
    facts.movements.some((row) => row.id === paid.movementId),
    false,
  );
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
  assert.equal(
    store.createCommitment(creation).snapshot.facts.commitments.at(-1).paymentMovementId,
    null,
  );
});

test('F10d: worker expõe só contratos próprios, repete sem duplicar e recusa campos arbitrários', async (t) => {
  const { root, close } = await temporary(t),
    client = new StorageClient(root);
  close(() => client.close());
  const made = await client.createCommitment(bill());
  assert.equal(made.ok, true);
  const draft = await client.getCommitmentPayment(made.value.commitmentId);
  assert.equal(draft.ok, true);
  const input = payment(draft.value),
    paid = await client.registerCommitmentPayment(input);
  assert.equal(paid.ok, true);
  assert.equal(
    (await client.registerCommitmentPayment(input)).value.movementId,
    paid.value.movementId,
  );
  assert.equal(
    (await client.registerCommitmentPayment({ ...input, extra: true })).error.code,
    'invalid-request',
  );
  assert.equal((await client.getCommitmentPayment(made.value.commitmentId)).ok, false);
});
