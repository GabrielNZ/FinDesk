import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createDemoScenario, DEMO_EXCHANGE_RATE } = require('../../out/fixtures/financas/demo.js');
const { withSeptemberHistory } = require('../../out/fixtures/financas/comparison-history.js');
const { withSecondCard } = require('../../out/fixtures/financas/card-wallet.js');
const { withCardRefund } = require('../../out/fixtures/financas/card-refund.js');
const { withCommitments } = require('../../out/fixtures/financas/commitments.js');
const { withCommitmentDetails } = require('../../out/fixtures/financas/commitment-details.js');
const {
  commitmentHistoryChart,
  historyChartGeometry,
} = require('../../out/application/commitment-history-chart.js');
function snapshot() {
  const s = createDemoScenario();
  return withCommitmentDetails(
    withCommitments(
      withCardRefund(
        withSecondCard(
          withSeptemberHistory({
            formatVersion: 1,
            seedVersion: 1,
            seedId: 'demo-financas-v1',
            asOf: s.clock.today(),
            timezone: s.timezone,
            facts: s.facts,
          }),
        ),
      ),
    ),
  );
}
const chart = (s, mode = 'original', rate = DEMO_EXCHANGE_RATE) =>
  commitmentHistoryChart(s, 'series-energy-demo', mode, rate);
const series = (s) => s.facts.commitmentSeries[0];
const occurrence = (s) => s.facts.commitments.find((item) => item.id === 'commitment-energy-demo');
function extraPayment(s) {
  const original = occurrence(s),
    movement = s.facts.movements.find((item) => item.id === original.paymentMovementId);
  s.facts.movements.push({
    ...movement,
    id: 'paid-twice-day',
    origin: { ...movement.origin, externalId: 'paid-twice-day' },
  });
  s.facts.commitments.push({
    ...original,
    id: 'prepaid-november',
    dueOn: '2026-11-15',
    paymentMovementId: 'paid-twice-day',
    origin: { ...original.origin, externalId: 'prepaid-november' },
  });
}
test('D201/D202: dez pagamentos, R$ 1.030 conhecidos, datas efetivas e lacunas sem alterar fatos', () => {
  const s = snapshot(),
    before = structuredClone(s),
    data = chart(s);
  assert.equal(data.status, 'ready');
  assert.equal(data.count, 10);
  assert.deepEqual(data.total, { minorUnits: 103000, currency: 'BRL' });
  assert.deepEqual(data.range, { start: '2025-11-15', end: '2026-10-15' });
  assert.deepEqual(data.gaps, [{ start: '2026-08-01', end: '2026-09-30' }]);
  assert.equal(data.days[0].cumulative.minorUnits, 10000);
  assert.equal(data.days.at(-1).payments[0].amount.minorUnits, 12000);
  assert.deepEqual(s, before);
});
test('não inclui previsões, pendências, nomes coincidentes ou pagamentos após a referência', () => {
  const s = snapshot();
  occurrence(s).paymentMovementId = null;
  assert.equal(chart(s).count, 9);
  s.asOf = '2026-07-01';
  assert.equal(chart(s).count, 8);
  assert.equal(commitmentHistoryChart(s, 'outra-serie', 'original', null).status, 'empty');
});
test('valor ausente bloqueia soma parcial, zero continua sendo um pagamento conhecido', () => {
  const s = snapshot();
  series(s).priorHistory[0].amount = null;
  assert.equal(chart(s).status, 'missing-value');
  assert.equal(chart(s).total, null);
  assert.deepEqual(chart(s).days, []);
  series(s).priorHistory[0].amount = { minorUnits: 0, currency: 'BRL' };
  const data = chart(s);
  assert.equal(data.count, 10);
  assert.equal(data.total.minorUnits, 93000);
  assert.equal(data.days[0].cumulative.minorUnits, 0);
});
test('estouro de precisão não apresenta acumulado parcial', () => {
  const s = snapshot();
  for (const item of series(s).priorHistory.slice(0, 2))
    item.amount = { minorUnits: Number.MAX_SAFE_INTEGER, currency: 'BRL' };
  const data = chart(s);
  assert.equal(data.status, 'precision');
  assert.equal(data.total, null);
  assert.deepEqual(historyChartGeometry(data, 'cumulative').points, []);
});
test('converte acumulado original uma vez, sem somar parcelas arredondadas da conversão', () => {
  const s = snapshot();
  assert.deepEqual(chart(s, 'USD').total, { minorUnits: 20600, currency: 'USD' });
  assert.equal(chart(s, 'USD', null).status, 'conversion');
  assert.equal(chart(s, 'USD', { ...DEMO_EXCHANGE_RATE, on: '2027-01-01' }).status, 'conversion');
  occurrence(s).paymentMovementId = null;
  series(s).priorHistory = series(s)
    .priorHistory.slice(0, 2)
    .map((item) => ({ ...item, amount: { minorUnits: 3, currency: 'BRL' } }));
  const data = chart(s, 'USD');
  assert.equal(
    data.days.reduce((sum, day) => sum + day.payments[0].amount.minorUnits, 0),
    2,
  );
  assert.equal(data.total.minorUnits, 1);
});
test('mesma data agrupa acumulado diário, conserva valores individuais e vencimento adiantado', () => {
  const s = snapshot();
  extraPayment(s);
  const data = chart(s),
    last = data.days.at(-1);
  assert.equal(data.count, 11);
  assert.equal(data.days.length, 10);
  assert.equal(last.cumulative.minorUnits, 115000);
  assert.equal(last.payments.length, 2);
  assert.equal(
    last.payments.find((item) => item.id === 'movement:paid-twice-day').dueOn,
    '2026-11-15',
  );
  const cumulative = historyChartGeometry(data, 'cumulative'),
    payments = historyChartGeometry(data, 'payment');
  assert.equal(cumulative.points.length, 10);
  assert.equal(payments.points.length, 11);
  assert.equal(payments.points.at(-1).x, payments.points.at(-2).x);
  assert.equal(payments.ticks[0].value.minorUnits, 12000);
});
test('remover vínculo retira apenas a evidência desse pagamento, preservando saída no extrato', () => {
  const s = snapshot();
  extraPayment(s);
  s.facts.commitments.at(-1).paymentMovementId = null;
  assert.equal(chart(s).count, 10);
  assert.equal(chart(s).total.minorUnits, 103000);
  assert.ok(s.facts.movements.some((item) => item.id === 'paid-twice-day'));
});
test('geometria em degraus, lacuna quebra somente linha por pagamento e escalas são finitas', () => {
  const data = chart(snapshot()),
    cumulative = historyChartGeometry(data, 'cumulative'),
    payment = historyChartGeometry(data, 'payment');
  assert.match(cumulative.path, / H.* V/);
  assert.ok(cumulative.area.endsWith(' Z'));
  assert.equal(cumulative.gaps.length, 1);
  assert.equal((payment.path.match(/M/g) ?? []).length, 2);
  assert.equal(payment.area, '');
  for (const geometry of [cumulative, payment])
    for (const point of geometry.points) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
      assert.ok(point.x >= 4 && point.x <= 296 && point.y >= 8 && point.y <= 92);
    }
});
test('registro único/zero não inventa curva ou área; série sem pagamentos mantém estado vazio', () => {
  const s = snapshot();
  occurrence(s).paymentMovementId = null;
  series(s).priorHistory = series(s).priorHistory.slice(0, 1);
  series(s).priorHistory[0].amount = { minorUnits: 0, currency: 'BRL' };
  const single = historyChartGeometry(chart(s), 'cumulative');
  assert.equal(single.area, '');
  assert.equal(single.points.length, 1);
  assert.equal(single.points[0].x, 150);
  assert.equal(single.points[0].y, 92);
  series(s).priorHistory = [];
  assert.equal(chart(s).status, 'empty');
  assert.equal(chart(s).total, null);
});
test('frequência anual não apresenta meses normais entre vencimentos como faltantes', () => {
  const s = snapshot();
  series(s).frequency = 'annual';
  assert.deepEqual(chart(s).gaps, []);
});
test('origem duplicada ou moeda incompatível são rejeitadas, sem deduplicação por nome', () => {
  const s = snapshot();
  series(s).priorHistory.push({ ...series(s).priorHistory[0], id: 'duplicado' });
  assert.throws(() => chart(s));
  series(s).priorHistory.pop();
  series(s).priorHistory[0].amount = { minorUnits: 10000, currency: 'USD' };
  assert.throws(() => chart(s));
});
