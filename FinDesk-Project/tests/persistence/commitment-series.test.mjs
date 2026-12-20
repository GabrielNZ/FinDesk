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
const { validateSnapshot, validateRequest } = require('../../out/desktop/storage/contracts.js');
const { commitments, commitmentTotals } = require('../../out/application/commitments.js');
const { commitmentInsight } = require('../../out/application/commitment-insight.js');
const { accountBalanceAt } = require('../../out/domain/finance.js');
const { scheduledId } = require('../../out/domain/commitment-schedule.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-recurring-commitment-'));
  const closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-recurring-commitment-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return { root, close: (operation) => closers.unshift(operation) };
}
const input = (changes = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  name: 'Aluguel recorrente',
  amountMinor: 90000,
  firstOn: '2026-11-05',
  until: null,
  frequency: 'monthly',
  destination: null,
  categoryId: 'casa',
  ...changes,
});
const rows = (snapshot, start, end, account = 'demo-a') =>
  commitments(snapshot, account, { start, end }).periodRows.filter(
    (row) => row.occurrence?.nature === 'planned',
  );
const pay = (draft, payment = { mode: 'new', on: '2026-10-29', categoryId: 'casa' }) => ({
  requestId: randomUUID(),
  commitmentId: draft.commitmentId,
  expectedToken: draft.token,
  payment,
});

test('F10f: mensal mantém âncora 31→28→31, término inclusivo e agenda além de doze meses', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  store.createCommitmentSeries(input({ firstOn: '2026-10-31' }));
  const snapshot = store.readDemo();
  assert.equal(rows(snapshot, '2027-02-01', '2027-02-28')[0].dueOn, '2027-02-28');
  assert.equal(rows(snapshot, '2027-03-01', '2027-03-31')[0].dueOn, '2027-03-31');
  assert.equal(rows(snapshot, '2028-02-01', '2028-02-29')[0].dueOn, '2028-02-29');
  assert.equal(rows(snapshot, '2035-10-01', '2035-10-31')[0].dueOn, '2035-10-31');
  store.createCommitmentSeries(
    input({ name: 'Agenda com término', firstOn: '2026-10-31', until: '2027-02-28' }),
  );
  const after = store.readDemo();
  assert.equal(rows(after, '2027-02-01', '2027-02-28').length, 2);
  assert.equal(rows(after, '2027-03-01', '2027-03-31').length, 1);
});

test('F10f: anual de 29/02 recupera bissexto e mantém cobrança integral, inclusive limite 9999', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  store.createCommitmentSeries(
    input({ firstOn: '2028-02-29', frequency: 'annual', amountMinor: 120000 }),
  );
  const snapshot = store.readDemo();
  assert.equal(rows(snapshot, '2029-01-01', '2029-01-31').length, 0);
  for (const [start, end, expected] of [
    ['2029-02-01', '2029-02-28', '2029-02-28'],
    ['2032-02-01', '2032-02-29', '2032-02-29'],
    ['9999-02-01', '9999-02-28', '9999-02-28'],
  ]) {
    const row = rows(snapshot, start, end)[0];
    assert.equal(row.dueOn, expected);
    assert.equal(row.amount.minorUnits, 120000);
    assert.equal(row.planned, true);
  }
});

test('F10f: cadastro idempotente não altera caixa/histórico e consulta/draft não gravam previsões', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const before = store.readDemo(),
    request = input(),
    created = store.createCommitmentSeries(request);
  assert.equal(created.snapshot.formatVersion, 5);
  assert.equal(created.snapshot.seedVersion, 6);
  assert.deepEqual(created.snapshot.facts.movements, before.facts.movements);
  assert.deepEqual(created.snapshot.facts.commitments, before.facts.commitments);
  assert.deepEqual(created.snapshot.facts.commitmentSeries[0], before.facts.commitmentSeries[0]);
  assert.equal(store.createCommitmentSeries(request).commitmentId, created.commitmentId);
  assert.throws(() => store.createCommitmentSeries({ ...request, amountMinor: 1 }));
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const bytes = () => db.prepare('SELECT payload FROM demo_state').get().payload;
  const saved = bytes();
  rows(created.snapshot, '2040-11-01', '2040-11-30');
  const draft = store.getCommitmentPayment(created.commitmentId);
  assert.equal(draft.snapshot.facts.commitments.at(-1).nature, 'planned');
  assert.equal(bytes(), saved);
  assert.deepEqual(store.readDemo(), created.snapshot);
  const row = rows(created.snapshot, '2026-11-01', '2026-11-30')[0];
  assert.equal(commitmentInsight(created.snapshot, row).paymentCount, 0);
  assert.equal(commitmentInsight(created.snapshot, row).previous, null);
});

test('F10f: pagamento materializa apenas o vencimento escolhido e comparação conta somente pagamentos reais', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const made = store.createCommitmentSeries(input()),
    before = store.readDemo();
  const request = pay(store.getCommitmentPayment(made.commitmentId));
  const paid = store.registerCommitmentPayment(request);
  assert.equal(paid.snapshot.facts.commitments.length, before.facts.commitments.length + 1);
  assert.equal(paid.snapshot.facts.movements.length, before.facts.movements.length + 1);
  assert.equal(
    accountBalanceAt(paid.snapshot.facts, 'demo-a', before.asOf).minorUnits,
    accountBalanceAt(before.facts, 'demo-a', before.asOf).minorUnits - 90000,
  );
  assert.equal(store.registerCommitmentPayment(request).movementId, paid.movementId);
  assert.equal(rows(paid.snapshot, '2026-11-01', '2026-11-30').length, 1);
  assert.equal(rows(paid.snapshot, '2026-11-01', '2026-11-30')[0].planned, false);
  const future = rows(paid.snapshot, '2026-12-01', '2026-12-31')[0],
    insight = commitmentInsight(paid.snapshot, future);
  assert.equal(future.planned, true);
  assert.equal(future.payment, null);
  assert.equal(insight.paymentCount, 1);
  assert.equal(insight.previous.dueOn, '2026-11-05');
  assert.equal(paid.snapshot.facts.commitmentSeries.at(-1).priorHistory.length, 0);
});

test('F10f: vínculo existente/correção/remoção preservam caixa, outros meses e pedidos antigos', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const expense = (on) =>
    store.createExpense({
      requestId: randomUUID(),
      accountId: 'demo-a',
      on,
      amountMinor: 90000,
      description: 'Saída registrada',
      merchant: { mode: 'none' },
      classification: { mode: 'manual', categoryId: null },
    });
  const a = expense('2026-10-22'),
    b = expense('2026-10-23'),
    made = store.createCommitmentSeries(input());
  const before = store.readDemo(),
    original = pay(store.getCommitmentPayment(made.commitmentId), {
      mode: 'existing',
      movementId: a.movementId,
    });
  store.registerCommitmentPayment(original);
  const correction = (draft, id) => ({
    requestId: randomUUID(),
    commitmentId: draft.commitmentId,
    expectedToken: draft.token,
    correction: id ? { mode: 'replace', movementId: id } : { mode: 'unlink' },
  });
  store.correctCommitmentPayment(
    correction(store.getCommitmentPaymentCorrection(made.commitmentId), b.movementId),
  );
  const result = store.correctCommitmentPayment(
    correction(store.getCommitmentPaymentCorrection(made.commitmentId)),
  );
  assert.deepEqual(result.snapshot.facts.movements, before.facts.movements);
  assert.equal(rows(result.snapshot, '2026-11-01', '2026-11-30')[0].planned, true);
  assert.equal(rows(result.snapshot, '2026-12-01', '2026-12-31')[0].payment, null);
  assert.equal(
    commitmentInsight(result.snapshot, rows(result.snapshot, '2026-12-01', '2026-12-31')[0])
      .paymentCount,
    0,
  );
  assert.equal(store.registerCommitmentPayment(original).movementId, null);
  assert.throws(() => store.getCommitmentEdit(made.commitmentId));
});

test('F10f: moedas separadas e soma imprecisa não exibem subtotal parcial; previsão não vira saldo', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const before = store.readDemo();
  store.createCommitmentSeries(
    input({ firstOn: '2030-01-05', accountId: 'demo-u', amountMinor: 1234 }),
  );
  store.createCommitmentSeries(input({ firstOn: '2030-01-05', amountMinor: 90000 }));
  const snapshot = store.readDemo();
  const { ALL_ACCOUNTS } = require('../../out/application/finance-context.js');
  const all = commitments(snapshot, ALL_ACCOUNTS, { start: '2030-01-01', end: '2030-01-31' });
  assert.deepEqual(
    commitmentTotals(all.rows, 'original', snapshot.asOf, null)
      .values.map((v) => v.currency)
      .sort(),
    ['BRL', 'USD'],
  );
  assert.deepEqual(snapshot.facts.movements, before.facts.movements);
  store.createCommitmentSeries(
    input({ firstOn: '2031-01-05', amountMinor: Number.MAX_SAFE_INTEGER }),
  );
  store.createCommitmentSeries(
    input({ firstOn: '2031-01-05', amountMinor: Number.MAX_SAFE_INTEGER }),
  );
  const extreme = store.readDemo(),
    totals = commitmentTotals(
      rows(extreme, '2031-01-01', '2031-01-31'),
      'original',
      extreme.asOf,
      null,
    );
  assert.equal(totals.unavailable, true);
  assert.equal(totals.values.length, 0);
});

test('F10f: dados inválidos, arquivo e datas fora da regra não podem gerar pagamento', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const before = store.readDemo();
  for (const changes of [
    { firstOn: '2026-10-28' },
    { firstOn: '2027-02-29' },
    { until: '2026-10-30' },
    { amountMinor: 0 },
    { frequency: 'weekly' },
    { categoryId: 'unknown' },
    { accountId: 'unknown' },
    { extra: true },
  ])
    assert.throws(() => store.createCommitmentSeries(input(changes)));
  assert.deepEqual(store.readDemo(), before);
  const made = store.createCommitmentSeries(input()),
    series = made.snapshot.facts.commitmentSeries.at(-1);
  assert.throws(
    () => store.getCommitmentPayment(scheduledId(series.id, '2026-11-06')),
    (e) => e.code === 'invalid-request',
  );
  assert.throws(() => store.getCommitmentPayment(scheduledId(series.id, '2026-10-05')));
  assert.throws(() => store.getCommitmentPayment('commitment-energy-demo'));
  const clone = structuredClone(made.snapshot);
  clone.facts.commitmentSeries.at(-1).origin.kind = 'file';
  assert.throws(() => validateSnapshot(clone));
  const extra = structuredClone(made.snapshot);
  extra.facts.commitmentSeries.at(-1).schedule.extra = true;
  assert.throws(() => validateSnapshot(extra));
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'create-commitment-series',
      payload: input({ extra: true }),
    }),
  );
});

test('F10f: falha reverte criação/recibo e pagamento não deixa ocorrência ou débito órfão', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const bytes = () =>
    JSON.stringify(
      [
        'demo_state',
        'commitment_series_requests',
        'category_state',
        'category_rules',
        'expense_requests',
        'commitment_payments',
      ].map((table) => db.prepare(`SELECT * FROM ${table}`).all()),
    );
  const before = bytes(),
    request = input();
  db.exec(
    "CREATE TRIGGER fail_series BEFORE INSERT ON commitment_series_requests BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.createCommitmentSeries(request));
  assert.equal(bytes(), before);
  db.exec('DROP TRIGGER fail_series');
  const made = store.createCommitmentSeries(request),
    payRequest = pay(store.getCommitmentPayment(made.commitmentId)),
    created = bytes();
  db.exec(
    "CREATE TRIGGER fail_planned_payment BEFORE INSERT ON commitment_payments BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => store.registerCommitmentPayment(payRequest));
  assert.equal(bytes(), created);
  db.exec('DROP TRIGGER fail_planned_payment');
  store.registerCommitmentPayment(payRequest);
});

test('F10f: dois formulários do mesmo vencimento não duplicam gasto e criação repetida conserva vínculo atual', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const request = input(),
    made = store.createCommitmentSeries(request),
    a = store.getCommitmentPayment(made.commitmentId),
    b = store.getCommitmentPayment(made.commitmentId);
  const paid = store.registerCommitmentPayment(pay(a));
  assert.throws(
    () => store.registerCommitmentPayment(pay(b)),
    (e) => e.code === 'payment-conflict',
  );
  assert.deepEqual(store.readDemo(), paid.snapshot);
  assert.equal(
    store
      .createCommitmentSeries(request)
      .snapshot.facts.commitments.find((row) => row.id === made.commitmentId).paymentMovementId,
    paid.movementId,
  );
});

test('F10f: migração 9→10 preserva legado, reabre regra/ocorrência e restaura só a demo', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const before = store.readDemo();
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; DROP TABLE commitment_series_changes; DROP TABLE commitment_series_requests; PRAGMA user_version = 9',
  );
  db.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), before);
  assert.equal(store.info().schemaVersion, 14);
  const request = input(),
    made = store.createCommitmentSeries(request),
    paid = store.registerCommitmentPayment(pay(store.getCommitmentPayment(made.commitmentId)));
  store.close();
  store = new DemoStore(root);
  assert.equal(store.createCommitmentSeries(request).commitmentId, made.commitmentId);
  assert.equal(
    store.readDemo().facts.commitments.find((row) => row.id === made.commitmentId)
      .paymentMovementId,
    paid.movementId,
  );
  assert.equal(rows(store.readDemo(), '2040-11-01', '2040-11-30').length, 1);
  const restored = store.restoreDemo();
  assert.equal(restored.formatVersion, 4);
  assert.equal(
    restored.facts.commitmentSeries.some((s) => s.schedule),
    false,
  );
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
});

test('F10f: worker valida cadastro recorrente e identificador estável de pagamento/correção', async (t) => {
  const { root, close } = await temporary(t),
    client = new StorageClient(root);
  close(() => client.close());
  const made = await client.createCommitmentSeries(input());
  assert.equal(made.ok, true);
  const draft = await client.getCommitmentPayment(made.value.commitmentId);
  assert.equal(draft.ok, true);
  const paid = await client.registerCommitmentPayment(pay(draft.value));
  assert.equal(paid.ok, true);
  const correcting = await client.getCommitmentPaymentCorrection(made.value.commitmentId);
  assert.equal(correcting.ok, true);
  assert.equal(
    (await client.createCommitmentSeries(input({ extra: true }))).error.code,
    'invalid-request',
  );
});
