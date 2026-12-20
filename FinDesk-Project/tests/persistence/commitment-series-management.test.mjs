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
const { commitments } = require('../../out/application/commitments.js');
const { commitmentInsight } = require('../../out/application/commitment-insight.js');
const { scheduledId } = require('../../out/domain/commitment-schedule.js');
const { planSeriesChange } = require('../../out/application/commitment-series-management.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-series-management-'));
  const closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-series-management-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return { root, close: (operation) => closers.unshift(operation) };
}
const input = (extra = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  name: 'Aluguel recorrente',
  amountMinor: 90000,
  firstOn: '2026-11-05',
  until: null,
  frequency: 'monthly',
  destination: 'Destino original',
  categoryId: 'casa',
  ...extra,
});
const make = (store, extra = {}) => {
  const made = store.createCommitmentSeries(input(extra));
  return made.snapshot.facts.commitmentSeries.at(-1).id;
};
const edit = (from = '2026-12-05', extra = {}) => ({
  mode: 'edit',
  from,
  name: 'Aluguel revisado',
  amountMinor: 95000,
  destination: 'Novo destino',
  categoryId: null,
  ...extra,
});
const request = (draft, change) => ({
  requestId: randomUUID(),
  seriesId: draft.seriesId,
  expectedToken: draft.token,
  change,
});
const change = (store, id, value = edit()) =>
  store.changeCommitmentSeries(request(store.getCommitmentSeries(id), value));
const rows = (snapshot, id, start = '2026-11-01', end = '2027-03-31') =>
  commitments(snapshot, 'all', { start, end }).periodRows.filter(
    (row) => row.occurrence?.seriesId === id,
  );
const pay = (store, id, on = '2026-12-05') => {
  const draft = store.getCommitmentPayment(scheduledId(id, on));
  return store.registerCommitmentPayment({
    requestId: randomUUID(),
    commitmentId: draft.commitmentId,
    expectedToken: draft.token,
    payment: { mode: 'new', on: '2026-10-29', categoryId: 'casa' },
  });
};
const unlink = (store, id, on = '2026-12-05') => {
  const draft = store.getCommitmentPaymentCorrection(scheduledId(id, on));
  return store.correctCommitmentPayment({
    requestId: randomUUID(),
    commitmentId: draft.commitmentId,
    expectedToken: draft.token,
    correction: { mode: 'unlink' },
  });
};

test('F10g: vigências preservam novembro, alteram metadados futuros e não escrevem ao consultar', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store),
    before = store.readDemo();
  const result = change(store, id);
  assert.equal(result.snapshot.formatVersion, 6);
  assert.deepEqual(result.snapshot.facts.movements, before.facts.movements);
  assert.deepEqual(result.snapshot.facts.commitments, before.facts.commitments);
  const list = rows(result.snapshot, id);
  assert.deepEqual(
    list.map((row) => row.amount.minorUnits),
    [90000, 95000, 95000, 95000, 95000],
  );
  assert.equal(list[0].name, 'Aluguel recorrente');
  assert.equal(list[1].name, 'Aluguel revisado');
  assert.equal(list[1].occurrence.destination, 'Novo destino');
  assert.equal(list[1].occurrence.categoryId, null);
  assert.equal(commitmentInsight(result.snapshot, list[1]).paymentCount, 0);
  assert.equal(commitmentInsight(result.snapshot, list[1]).previous, null);
  change(store, id, edit('2027-03-05', { amountMinor: 100000 }));
  const newer = change(store, id, edit('2027-02-05', { amountMinor: 97500 }));
  assert.deepEqual(
    rows(newer.snapshot, id).map((row) => row.amount.minorUnits),
    [90000, 95000, 95000, 97500, 97500],
  );
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  const bytes = () => db.prepare('SELECT payload FROM demo_state').get().payload;
  const saved = bytes();
  store.getCommitmentSeries(id);
  rows(store.readDemo(), id, '2040-01-01', '2040-12-31');
  assert.equal(bytes(), saved);
  assert.equal(store.createCommitmentSeries(input()).snapshot.formatVersion, 6);
});

test('F10g/D198: pagamento adiantado conserva regra original após edição, encerramento e remoção', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store),
    paid = pay(store, id),
    ledger = paid.snapshot.facts.movements;
  change(store, id);
  const ended = change(store, id, { mode: 'end', until: '2026-11-30' });
  const kept = rows(ended.snapshot, id).find((row) => row.dueOn === '2026-12-05');
  assert.equal(kept.amount.minorUnits, 90000);
  assert.equal(kept.payment.id, paid.movementId);
  assert.deepEqual(ended.snapshot.facts.movements, ledger);
  const unlinked = unlink(store, id),
    pending = rows(unlinked.snapshot, id).find((row) => row.dueOn === '2026-12-05');
  assert.equal(pending.amount.minorUnits, 90000);
  assert.equal(pending.name, 'Aluguel recorrente');
  assert.equal(pending.preserved, true);
  assert.equal(pending.planned, false);
  assert.equal(pending.payment, null);
  assert.equal(
    rows(unlinked.snapshot, id).some((row) => row.dueOn === '2027-01-05'),
    false,
  );
  assert.deepEqual(unlinked.snapshot.facts.movements, ledger);
  assert.equal(
    store
      .getCommitmentPayment(pending.occurrence.id)
      .snapshot.facts.commitments.find((row) => row.id === pending.occurrence.id).amount.minorUnits,
    90000,
  );
});

test('F10g: ocorrência paga com vigência nova retém evidência mesmo após outra alteração', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store);
  change(store, id);
  const paid = pay(store, id),
    occurrence = paid.snapshot.facts.commitments.at(-1);
  assert.ok(occurrence.ruleRevisionId);
  assert.equal(occurrence.amount.minorUnits, 95000);
  const second = change(store, id, edit('2026-12-05', { amountMinor: 100000 }));
  assert.equal(
    rows(second.snapshot, id).find((row) => row.dueOn === '2026-12-05').amount.minorUnits,
    95000,
  );
  assert.equal(
    rows(second.snapshot, id).find((row) => row.dueOn === '2027-01-05').amount.minorUnits,
    100000,
  );
  const unlinked = unlink(store, id);
  assert.equal(
    rows(unlinked.snapshot, id).find((row) => row.dueOn === '2026-12-05').amount.minorUnits,
    95000,
  );
  validateSnapshot(unlinked.snapshot);
});

test('F10g: término inclusivo, antes do primeiro vencimento e séries anual/USD preservam âncoras', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store, { firstOn: '2026-10-31' });
  change(store, id, edit('2027-02-28'));
  const ended = change(store, id, { mode: 'end', until: '2027-03-31' });
  assert.deepEqual(
    rows(ended.snapshot, id, '2027-02-01', '2027-04-30').map((row) => [
      row.dueOn,
      row.amount.minorUnits,
    ]),
    [
      ['2027-02-28', 95000],
      ['2027-03-31', 95000],
    ],
  );
  const annual = make(store, {
    accountId: 'demo-u',
    firstOn: '2028-02-29',
    frequency: 'annual',
    amountMinor: 10000,
  });
  const changed = change(store, annual, edit('2029-02-28', { amountMinor: 12000 }));
  assert.deepEqual(
    rows(changed.snapshot, annual, '2032-01-01', '2032-12-31').map((row) => [
      row.dueOn,
      row.amount.currency,
      row.amount.minorUnits,
    ]),
    [['2032-02-29', 'USD', 12000]],
  );
  const empty = make(store);
  const stopped = change(store, empty, { mode: 'end', until: '2026-10-29' });
  assert.equal(rows(stopped.snapshot, empty).length, 0);
  assert.equal(store.getCommitmentSeries(empty).seriesId, empty);
});

test('F10g: validações fechadas recusam datas, origem, campos extras e versões corrompidas', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store, { until: '2027-05-05' }),
    draft = store.getCommitmentSeries(id);
  for (const invalid of [
    edit('2026-10-05'),
    edit('2026-12-06'),
    edit('2026-12-05', { amountMinor: 0 }),
    edit('2026-12-05', { categoryId: 'missing' }),
    edit('2026-12-05', { frequency: 'annual' }),
    { mode: 'end', until: '2026-10-28' },
    { mode: 'end', until: '2027-06-05' },
  ])
    assert.throws(() => store.changeCommitmentSeries(request(draft, invalid)));
  assert.throws(() => store.getCommitmentSeries('commitment-energy-series-demo'));
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'change-commitment-series',
      payload: { ...request(draft, edit()), sql: 'x' },
    }),
  );
  const changed = change(store, id);
  const bad = structuredClone(changed.snapshot);
  bad.facts.commitmentSeries.at(-1).management.revisions[0].amount.currency = 'USD';
  assert.throws(() => validateSnapshot(bad));
  const extra = structuredClone(changed.snapshot);
  extra.facts.commitmentSeries.at(-1).management.extra = true;
  assert.throws(() => validateSnapshot(extra));
  const invalid = structuredClone(pay(store, id).snapshot);
  invalid.facts.commitments.at(-1).ruleRevisionId = randomUUID();
  assert.throws(() => validateSnapshot(invalid));
});

test('F10g: tokens detectam alteração, ciclo de pagamento e repetição não restaura regra anterior', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store),
    first = store.getCommitmentSeries(id),
    pending = store.getCommitmentPayment(scheduledId(id, '2027-01-05'));
  const original = request(first, edit());
  store.changeCommitmentSeries(original);
  assert.throws(() => store.changeCommitmentSeries(request(first, edit('2027-01-05'))), {
    code: 'series-conflict',
  });
  assert.throws(
    () =>
      store.registerCommitmentPayment({
        requestId: randomUUID(),
        commitmentId: pending.commitmentId,
        expectedToken: pending.token,
        payment: { mode: 'new', on: '2026-10-29', categoryId: null },
      }),
    { code: 'payment-conflict' },
  );
  const beforePayment = store.getCommitmentSeries(id);
  pay(store, id);
  unlink(store, id);
  assert.throws(() => store.changeCommitmentSeries(request(beforePayment, edit('2027-01-05'))), {
    code: 'series-conflict',
  });
  const ended = change(store, id, { mode: 'end', until: '2026-11-30' });
  const repeated = store.changeCommitmentSeries(original);
  assert.equal(repeated.replayed, true);
  assert.deepEqual(repeated.snapshot, ended.snapshot);
  assert.throws(() => store.changeCommitmentSeries({ ...original, change: edit('2027-01-05') }));
});

test('F10g: falha no recibo reverte alteração/encerramento e preserva regra e caixa', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store),
    before = store.readDemo(),
    db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  db.exec(
    "CREATE TRIGGER fail_series_changes BEFORE INSERT ON commitment_series_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  for (const action of [edit(), { mode: 'end', until: '2026-11-30' }]) {
    assert.throws(() => change(store, id, action));
    assert.deepEqual(store.readDemo(), before);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM commitment_series_changes').get().n, 0);
  db.exec('DROP TRIGGER fail_series_changes');
  assert.equal(change(store, id).snapshot.formatVersion, 6);
});

test('F10g: migração 10→11 não reescreve formato 5; reabertura e restauração preservam preferências', async (t) => {
  const { root, close } = await temporary(t);
  let store = new DemoStore(root);
  close(() => store.close());
  const id = make(store),
    before = store.readDemo();
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; DROP TABLE commitment_series_changes; PRAGMA user_version = 10',
  );
  db.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), before);
  assert.equal(store.info().schemaVersion, 14);
  const changed = change(store, id);
  store.close();
  store = new DemoStore(root);
  assert.deepEqual(store.readDemo(), changed.snapshot);
  store.restoreDemo();
  assert.equal(store.readDemo().formatVersion, 4);
  assert.equal(store.readCommitmentPreferences().period, 'next-30-days');
  const read = new DatabaseSync(join(root, 'demo.sqlite'));
  try {
    assert.equal(read.prepare('SELECT count(*) AS n FROM commitment_series_changes').get().n, 0);
  } finally {
    read.close();
  }
});

test('F10g: pendências antigas mantêm a vigência anterior e término incompatível é recusado', async (t) => {
  const { root, close } = await temporary(t),
    store = new DemoStore(root);
  close(() => store.close());
  const id = make(store, { until: '2028-11-05' });
  change(store, id);
  const advanced = { ...store.readDemo(), asOf: '2027-01-06' };
  const next = planSeriesChange(advanced, store.readCategories(), {
    requestId: randomUUID(),
    seriesId: id,
    expectedToken: '0'.repeat(64),
    change: edit('2027-02-05', { amountMinor: 100000 }),
  });
  const queried = commitments(next, 'all', { start: '2027-03-01', end: '2027-03-31' });
  assert.deepEqual(
    queried.previous
      .filter((row) => row.occurrence?.seriesId === id)
      .map((row) => row.amount.minorUnits),
    [90000, 95000, 95000],
  );
  const invalid = structuredClone(next);
  invalid.facts.commitmentSeries.at(-1).management.endedOn = '2029-01-01';
  assert.throws(() => validateSnapshot(invalid));
});

test('F10g: worker recusa contratos abertos e mantém estado atual em pedidos concorrentes', async (t) => {
  const { root, close } = await temporary(t),
    client = new StorageClient(root);
  close(() => client.close());
  const made = await client.createCommitmentSeries(input());
  assert.equal(made.ok, true);
  const id = made.value.snapshot.facts.commitmentSeries.at(-1).id;
  const a = await client.getCommitmentSeries(id),
    b = await client.getCommitmentSeries(id);
  const cmd = request(a.value, edit());
  assert.equal((await client.changeCommitmentSeries(cmd)).ok, true);
  assert.equal(
    (await client.changeCommitmentSeries(request(b.value, edit('2027-01-05')))).error.code,
    'series-conflict',
  );
  assert.equal(
    (await client.changeCommitmentSeries({ ...cmd, extra: true })).error.code,
    'invalid-request',
  );
  assert.equal((await client.changeCommitmentSeries(cmd)).value.replayed, true);
});
