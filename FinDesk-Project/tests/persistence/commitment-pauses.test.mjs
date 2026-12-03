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
const { scheduledId, nextScheduledOn } = require('../../out/domain/commitment-schedule.js');

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-commitment-pauses-')),
    closers = [];
  t.after(async () => {
    for (const close of closers) await close();
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-commitment-pauses-')
    )
      throw new Error('Perfil inválido.');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const store = new DemoStore(root);
  closers.push(() => store.close());
  return { root, store, close: (operation) => closers.unshift(operation) };
}
const input = (extra = {}) => ({
  requestId: randomUUID(),
  accountId: 'demo-a',
  name: 'Recorrência com pausa',
  amountMinor: 90000,
  firstOn: '2026-11-05',
  until: null,
  frequency: 'monthly',
  destination: null,
  categoryId: 'casa',
  ...extra,
});
const make = (store, extra = {}) =>
  store.createCommitmentSeries(input(extra)).snapshot.facts.commitmentSeries.at(-1).id;
const request = (draft, change) => ({
  requestId: randomUUID(),
  seriesId: draft.seriesId,
  expectedToken: draft.token,
  change,
});
const apply = (store, id, change) =>
  store.changeCommitmentSeries(request(store.getCommitmentSeries(id), change));
const action = (store, id, mode, from) => apply(store, id, { mode, from });
const series = (snapshot, id) => snapshot.facts.commitmentSeries.find((item) => item.id === id);
const rows = (snapshot, id, start = '2026-11-01', end = '2027-03-31') =>
  commitments(snapshot, 'all', { start, end }).periodRows.filter(
    (row) => row.occurrence?.seriesId === id,
  );
const pay = (store, id, on) => {
  const draft = store.getCommitmentPayment(scheduledId(id, on));
  return store.registerCommitmentPayment({
    requestId: randomUUID(),
    commitmentId: draft.commitmentId,
    expectedToken: draft.token,
    payment: { mode: 'new', on: '2026-10-29', categoryId: 'casa' },
  });
};

test('F10h: pausa omite previsão sem acumular e retomada conserva dia e vigência do valor', async (t) => {
  const { store } = await temporary(t),
    id = make(store),
    before = store.readDemo();
  apply(store, id, {
    mode: 'edit',
    from: '2026-12-05',
    name: 'Valor futuro',
    amountMinor: 95000,
    destination: 'Destino revisado',
    categoryId: null,
  });
  const paused = action(store, id, 'pause', '2026-11-01');
  assert.equal(paused.snapshot.formatVersion, 7);
  assert.equal(rows(paused.snapshot, id).length, 0);
  assert.equal(nextScheduledOn(series(paused.snapshot, id), '2026-10-29'), null);
  const resumed = action(store, id, 'resume', '2027-02-01');
  assert.deepEqual(
    rows(resumed.snapshot, id).map((row) => [row.dueOn, row.amount.minorUnits]),
    [
      ['2027-02-05', 95000],
      ['2027-03-05', 95000],
    ],
  );
  assert.equal(rows(resumed.snapshot, id)[0].occurrence.destination, 'Destino revisado');
  assert.deepEqual(resumed.snapshot.facts.movements, before.facts.movements);
  assert.deepEqual(resumed.snapshot.facts.commitments, before.facts.commitments);
});

test('F10h: intervalo inclusivo no início e exclusivo na retomada, cancelamento e pausas sucessivas', async (t) => {
  const { store } = await temporary(t),
    id = make(store);
  action(store, id, 'pause', '2026-11-05');
  assert.throws(() => store.getCommitmentPayment(scheduledId(id, '2026-11-05')));
  const cancelled = action(store, id, 'resume', '2026-11-05');
  assert.equal(rows(cancelled.snapshot, id)[0].dueOn, '2026-11-05');
  action(store, id, 'pause', '2026-11-05');
  const resumed = action(store, id, 'resume', '2027-01-05');
  assert.equal(rows(resumed.snapshot, id)[0].dueOn, '2027-01-05');
  action(store, id, 'pause', '2027-02-01');
  const again = action(store, id, 'resume', '2027-03-01');
  assert.deepEqual(
    rows(again.snapshot, id).map((row) => row.dueOn),
    ['2027-01-05', '2027-03-05'],
  );
  assert.equal(series(again.snapshot, id).management.pauses.length, 3);
});

test('F10h: pausa longa não limita agenda a 12 meses e preserva 31, bissexto e ano 9999', async (t) => {
  const { store } = await temporary(t),
    monthly = make(store, { firstOn: '2026-10-31' });
  action(store, monthly, 'pause', '2026-11-01');
  const short = action(store, monthly, 'resume', '2027-02-01');
  assert.deepEqual(
    rows(short.snapshot, monthly).map((row) => row.dueOn),
    ['2027-02-28', '2027-03-31'],
  );
  const annual = make(store, {
    firstOn: '2028-02-29',
    frequency: 'annual',
    accountId: 'demo-u',
    amountMinor: 10000,
  });
  action(store, annual, 'pause', '2028-02-01');
  const long = action(store, annual, 'resume', '2032-02-29');
  assert.equal(nextScheduledOn(series(long.snapshot, annual), '2026-10-29'), '2032-02-29');
  assert.deepEqual(
    rows(long.snapshot, annual, '2032-01-01', '2032-12-31').map((row) => [
      row.dueOn,
      row.amount.currency,
    ]),
    [['2032-02-29', 'USD']],
  );
  action(store, annual, 'pause', '2033-01-01');
  const edge = action(store, annual, 'resume', '9999-02-28');
  assert.equal(nextScheduledOn(series(edge.snapshot, annual), '2026-10-29'), '2032-02-29');
  assert.equal(nextScheduledOn(series(edge.snapshot, annual), '2033-01-01'), '9999-02-28');
});

test('F10h/D198: pago adiantado dentro da pausa permanece e remoção conserva compromisso e despesa', async (t) => {
  const { store } = await temporary(t),
    id = make(store),
    paid = pay(store, id, '2026-12-05');
  action(store, id, 'pause', '2026-11-01');
  assert.equal(rows(store.readDemo(), id).length, 1);
  assert.equal(rows(store.readDemo(), id)[0].status, 'paid');
  const correcting = store.getCommitmentPaymentCorrection(scheduledId(id, '2026-12-05'));
  const unlinked = store.correctCommitmentPayment({
    requestId: randomUUID(),
    commitmentId: correcting.commitmentId,
    expectedToken: correcting.token,
    correction: { mode: 'unlink' },
  });
  assert.equal(rows(unlinked.snapshot, id)[0].preserved, true);
  assert.equal(rows(unlinked.snapshot, id)[0].amount.minorUnits, 90000);
  assert.deepEqual(unlinked.snapshot.facts.movements, paid.snapshot.facts.movements);
  assert.equal(
    store.getCommitmentPayment(correcting.commitmentId).snapshot.facts.commitments.at(-1).amount
      .minorUnits,
    90000,
  );
  const resumed = action(store, id, 'resume', '2027-02-01');
  assert.equal(rows(resumed.snapshot, id).filter((row) => row.dueOn === '2026-12-05').length, 1);
});

test('F10h: pendências anteriores permanecem, meses pausados não viram atrasos e encerrar não reabre', async (t) => {
  const { store } = await temporary(t),
    id = make(store, { firstOn: '2026-10-29' });
  action(store, id, 'pause', '2026-11-01');
  const resumed = action(store, id, 'resume', '2027-02-01');
  const advanced = { ...resumed.snapshot, asOf: '2027-03-01' };
  const query = commitments(advanced, 'all', { start: '2027-03-01', end: '2027-03-31' });
  assert.deepEqual(
    query.previous.filter((row) => row.occurrence?.seriesId === id).map((row) => row.dueOn),
    ['2026-10-29', '2027-02-28'],
  );
});

test('F10h: término original/encerramento prevalecem sobre retomada e guardam histórico da pausa', async (t) => {
  const { store } = await temporary(t),
    id = make(store, { until: '2027-01-05' });
  action(store, id, 'pause', '2026-11-01');
  assert.throws(() => action(store, id, 'resume', '2027-01-06'));
  const resumed = action(store, id, 'resume', '2027-01-05');
  assert.deepEqual(
    rows(resumed.snapshot, id).map((row) => row.dueOn),
    ['2027-01-05'],
  );
  const another = make(store);
  action(store, another, 'pause', '2026-11-01');
  const ended = apply(store, another, { mode: 'end', until: '2026-11-30' });
  assert.equal(series(ended.snapshot, another).management.pauses.length, 1);
  assert.throws(() => action(store, another, 'resume', '2026-11-15'));
  assert.throws(() => action(store, another, 'pause', '2026-11-15'));
});

test('F10h: contratos/datas/intervalos inválidos e campo novo em legado são recusados', async (t) => {
  const { store } = await temporary(t),
    id = make(store);
  assert.throws(() => action(store, id, 'resume', '2026-11-01'));
  assert.throws(() => action(store, id, 'pause', '2026-10-28'));
  assert.throws(() => apply(store, id, { mode: 'pause', from: '2026-11-01', amountMinor: 5 }));
  assert.throws(() =>
    validateRequest({
      id: 1,
      operation: 'change-commitment-series',
      payload: {
        ...request(store.getCommitmentSeries(id), { mode: 'pause', from: '2026-11-01' }),
        sql: 'x',
      },
    }),
  );
  const paused = action(store, id, 'pause', '2026-11-01');
  assert.throws(() => action(store, id, 'pause', '2026-12-01'));
  assert.throws(() => action(store, id, 'resume', '2026-10-31'));
  const legacy = structuredClone(paused.snapshot);
  legacy.formatVersion = 6;
  assert.throws(() => validateSnapshot(legacy));
  const bad = structuredClone(paused.snapshot);
  series(bad, id).management.pauses[0].extra = true;
  assert.throws(() => validateSnapshot(bad));
  const overlap = structuredClone(paused.snapshot);
  series(overlap, id).management.pauses.push({ id: randomUUID(), from: '2026-12-01', until: null });
  assert.throws(() => validateSnapshot(overlap));
  action(store, id, 'resume', '2027-02-01');
  assert.throws(() => action(store, id, 'pause', '2027-01-01'));
});

test('F10h: tokens anteriores à pausa e repetição de ações não alteram o estado atual', async (t) => {
  const { store } = await temporary(t),
    id = make(store),
    before = store.getCommitmentSeries(id),
    draft = store.getCommitmentPayment(scheduledId(id, '2026-12-05'));
  const cmd = request(before, { mode: 'pause', from: '2026-11-01' });
  store.changeCommitmentSeries(cmd);
  assert.throws(
    () => store.changeCommitmentSeries(request(before, { mode: 'resume', from: '2027-02-01' })),
    { code: 'series-conflict' },
  );
  assert.throws(
    () =>
      store.registerCommitmentPayment({
        requestId: randomUUID(),
        commitmentId: draft.commitmentId,
        expectedToken: draft.token,
        payment: { mode: 'new', on: '2026-10-29', categoryId: 'casa' },
      }),
    { code: 'payment-conflict' },
  );
  const resumed = action(store, id, 'resume', '2027-02-01');
  const repeated = store.changeCommitmentSeries(cmd);
  assert.equal(repeated.replayed, true);
  assert.deepEqual(repeated.snapshot, resumed.snapshot);
});

test('F10h: falha no recibo reverte pausa/retomada e reabertura/restauração preservam preferências', async (t) => {
  const { store, root, close } = await temporary(t),
    id = make(store),
    before = store.readDemo();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  close(() => db.close());
  db.exec(
    "CREATE TRIGGER fail_pause BEFORE INSERT ON commitment_series_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => action(store, id, 'pause', '2026-11-01'));
  assert.deepEqual(store.readDemo(), before);
  db.exec('DROP TRIGGER fail_pause');
  const paused = action(store, id, 'pause', '2026-11-01');
  db.exec(
    "CREATE TRIGGER fail_pause BEFORE INSERT ON commitment_series_changes BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
  );
  assert.throws(() => action(store, id, 'resume', '2027-02-01'));
  assert.deepEqual(store.readDemo(), paused.snapshot);
  db.exec('DROP TRIGGER fail_pause');
  store.saveCommitmentPreferences({ version: 1, period: 'next-30-days', view: 'split' });
  store.close();
  const reopened = new DemoStore(root);
  close(() => reopened.close());
  assert.equal(reopened.info().schemaVersion, 11);
  assert.deepEqual(reopened.readDemo(), paused.snapshot);
  assert.equal(reopened.createCommitmentSeries(input()).snapshot.formatVersion, 7);
  assert.equal(reopened.restoreDemo().formatVersion, 4);
  assert.equal(reopened.readCommitmentPreferences().period, 'next-30-days');
});

test('F10h: worker serializa pausa/retomada e leitura/cancelamento não grava fatos', async (t) => {
  const { store, root, close } = await temporary(t),
    id = make(store),
    before = store.readDemo();
  store.close();
  const client = new StorageClient(root);
  close(() => client.close());
  const a = await client.getCommitmentSeries(id),
    b = await client.getCommitmentSeries(id);
  assert.deepEqual((await client.getDemo()).value, before);
  const result = await client.changeCommitmentSeries(
    request(a.value, { mode: 'pause', from: '2026-11-01' }),
  );
  assert.equal(result.ok, true);
  assert.equal(
    (await client.changeCommitmentSeries(request(b.value, { mode: 'resume', from: '2027-02-01' })))
      .error.code,
    'series-conflict',
  );
  const current = await client.getCommitmentSeries(id);
  assert.equal(
    (
      await client.changeCommitmentSeries(
        request(current.value, { mode: 'resume', from: '2027-02-01' }),
      )
    ).ok,
    true,
  );
});
