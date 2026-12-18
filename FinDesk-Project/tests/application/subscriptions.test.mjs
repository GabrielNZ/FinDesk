import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const {
  parseCreateSubscription,
  planSubscription,
} = require('../../out/application/subscription-creation.js');
const {
  subscriptionPriceChart,
  subscriptionPriceGeometry,
} = require('../../out/application/subscription-price-chart.js');
const { createDemoScenario, DEMO_EXCHANGE_RATE } = require('../../out/fixtures/financas/demo.js');
const { initialSubscriptions } = require('../../out/fixtures/financas/subscriptions.js');
const {
  subscriptionRows,
  subscriptionSummary,
  subscriptionChargeTotals,
  parseSubscriptionCatalogue,
} = require('../../out/application/subscriptions.js');
const {
  defaultCardLayout,
  subscriptionCardId,
  normalizeSubscriptionLayout,
  projectCardLayout,
  mergeCardProjection,
  parseCardLayout,
  resizeCard,
  reorderCard,
} = require('../../out/application/card-layout.js');
function snapshot() {
  const s = createDemoScenario();
  return {
    formatVersion: 1,
    seedVersion: 1,
    seedId: 'demo-financas-v1',
    asOf: s.clock.today(),
    timezone: s.timezone,
    facts: s.facts,
  };
}

function priceFixture() {
  const s = snapshot();
  const row = subscriptionRows(
    s,
    initialSubscriptions(s),
    'all',
    'original',
    DEMO_EXCHANGE_RATE,
  ).find((item) => item.profile.id === 'sub-card');
  return { s, row };
}

test('F11c: cadastro mensal/anual só acrescenta acompanhamento, com conta/moeda e sem histórico inventado', () => {
  const s = snapshot(),
    catalogue = initialSubscriptions(s),
    before = JSON.stringify({ s, catalogue });
  const input = {
    requestId: '10000000-0000-4000-8000-000000000001',
    name: 'Meu Serviço',
    accountId: 'demo-a',
    paymentKind: 'account',
    paymentId: 'demo-a',
    periodicity: 'monthly',
    amountMinor: 2990,
    nextExpectedOn: '2026-11-01',
    imagePng: null,
  };
  const result = planSubscription(s, catalogue, input, 'sub-manual');
  assert.equal(JSON.stringify({ s, catalogue }), before);
  assert.deepEqual(result.snapshot.facts.movements, s.facts.movements);
  assert.deepEqual(result.snapshot.facts.purchases, s.facts.purchases);
  assert.deepEqual(result.snapshot.facts.invoices, s.facts.invoices);
  const rows = subscriptionRows(
    result.snapshot,
    result.catalogue,
    'all',
    'original',
    DEMO_EXCHANGE_RATE,
  );
  assert.equal(rows.at(-1).history.length, 0);
  assert.equal(
    subscriptionSummary(rows, result.snapshot, 'original', DEMO_EXCHANGE_RATE).values[0].minorUnits,
    13969,
  );
  assert.equal(
    subscriptionChargeTotals(rows, result.snapshot, 'original', DEMO_EXCHANGE_RATE).values[0]
      .minorUnits,
    36960,
  );
  const annual = planSubscription(
    s,
    catalogue,
    {
      ...input,
      periodicity: 'annual',
      accountId: 'demo-u',
      paymentId: 'demo-u',
      amountMinor: 12000,
    },
    'sub-usd',
  );
  assert.equal(annual.snapshot.facts.subscriptions.at(-1).billingAmount.currency, 'USD');
  assert.equal(
    subscriptionRows(annual.snapshot, annual.catalogue, 'demo-u', 'original', null)[0].equivalent
      .minorUnits,
    1000,
  );
});
test('F11c: contrato fechado rejeita valor/data, conta/cartão, imagem e campos inesperados', () => {
  const s = snapshot(),
    catalogue = initialSubscriptions(s);
  const input = {
    requestId: '10000000-0000-4000-8000-000000000001',
    name: 'Serviço',
    accountId: 'demo-a',
    paymentKind: 'card',
    paymentId: 'card-demo',
    periodicity: 'monthly',
    amountMinor: 2990,
    nextExpectedOn: '2026-11-01',
    imagePng: null,
  };
  assert.equal(
    planSubscription(s, catalogue, input, 'sub-new').catalogue.services.at(-1).payment.id,
    'card-demo',
  );
  for (const patch of [
    { amountMinor: 0 },
    { amountMinor: 1.1 },
    { amountMinor: Number.MAX_SAFE_INTEGER + 1 },
    { name: ' ' },
    { nextExpectedOn: '2026-10-28' },
    { nextExpectedOn: '2026-02-30' },
    { accountId: 'missing' },
    { paymentId: '../file' },
    { paymentId: 'missing' },
    { accountId: 'demo-u' },
    { periodicity: 'weekly' },
    { imagePng: 'data:image/svg+xml,evil' },
    { extra: true },
  ])
    assert.throws(() => planSubscription(s, catalogue, { ...input, ...patch }, 'sub-new'));
  assert.throws(() => parseCreateSubscription({ ...input, requestId: 'not-uuid' }));
});
test('F11b: diferença original, percentual e previsão isolada sem alterar fatos', () => {
  const { s, row } = priceFixture(),
    before = JSON.stringify({ s, row });
  const chart = subscriptionPriceChart(row, s, 'original', DEMO_EXCHANGE_RATE);
  assert.equal(chart.status, 'ready');
  assert.equal(chart.count, 2);
  assert.deepEqual(
    chart.points.map((point) => [point.on, point.amount.minorUnits, point.kind]),
    [
      ['2026-09-21', 3990, 'recorded'],
      ['2026-10-21', 4990, 'recorded'],
      ['2026-11-21', 4990, 'expected'],
    ],
  );
  assert.equal(chart.comparison.difference.minorUnits, 1000);
  assert.equal(chart.comparison.percentTenths, 251);
  assert.equal(JSON.stringify({ s, row }), before);
  const geometry = subscriptionPriceGeometry(chart);
  assert.equal((geometry.path.match(/L/g) ?? []).length, 1);
  assert.ok(!geometry.path.includes(`${geometry.points[2].x} ${geometry.points[2].y}`));
});
test('F11b: anual integral e ponto registrado isolado, sem extrapolar agenda', () => {
  const { s } = priceFixture();
  const row = subscriptionRows(
    s,
    initialSubscriptions(s),
    'all',
    'original',
    DEMO_EXCHANGE_RATE,
  ).find((item) => item.profile.id === 'sub-anual');
  const chart = subscriptionPriceChart(row, s, 'original', null);
  assert.equal(chart.count, 1);
  assert.equal(chart.comparison, null);
  assert.deepEqual(
    chart.points.map((p) => p.amount.minorUnits),
    [23990, 23990],
  );
  assert.equal(chart.points[1].on, '2027-10-20');
  assert.ok(!subscriptionPriceGeometry(chart).path.includes('L'));
});
test('F11b: conversão inversa só de apresentação, percentual usa originais', () => {
  const { s, row } = priceFixture();
  const chart = subscriptionPriceChart(row, s, 'USD', DEMO_EXCHANGE_RATE);
  assert.equal(chart.comparison.difference.minorUnits, 200);
  assert.equal(chart.comparison.percentTenths, 251);
  assert.deepEqual(
    chart.points.map((p) => p.amount.minorUnits),
    [798, 998, 998],
  );
  assert.equal(chart.points[0].original.currency, 'BRL');
  assert.equal(subscriptionPriceChart(row, s, 'USD', null).status, 'unavailable');
  assert.equal(subscriptionPriceChart(row, s, 'USD', null).points.length, 0);
});
test('F11b: ausência, previsão sem histórico e inativa sem nova previsão', () => {
  const { s, row } = priceFixture();
  const noHistory = { ...row, history: [] };
  const expected = subscriptionPriceChart(noHistory, s, 'original', null);
  assert.equal(expected.count, 0);
  assert.equal(expected.points.length, 1);
  assert.equal(expected.points[0].kind, 'expected');
  assert.equal(expected.comparison, null);
  const empty = subscriptionPriceChart(
    { ...noHistory, profile: { ...row.profile, status: 'inactive' } },
    s,
    'original',
    null,
  );
  assert.equal(empty.status, 'empty');
  assert.equal(empty.points.length, 0);
  assert.equal(subscriptionPriceGeometry(empty).points.length, 0);
});
test('F11b: mesmo dia preserva cobranças sem inventar ordem/comparação', () => {
  const { s, row } = priceFixture();
  const chart = subscriptionPriceChart(
    { ...row, history: [...row.history, { ...row.history[0], id: 'another' }] },
    s,
    'original',
    null,
  );
  assert.equal(chart.count, 3);
  assert.equal(chart.comparison, null);
  assert.equal(chart.points.filter((p) => p.on === '2026-10-21').length, 2);
  assert.ok(!subscriptionPriceGeometry(chart).path.includes('L'));
});
test('F11b: base zero mantém diferença sem percentual, queda usa sinal correto', () => {
  const { s, row } = priceFixture();
  const zero = subscriptionPriceChart(
    {
      ...row,
      history: row.history.map((p) =>
        p.on === '2026-09-21' ? { ...p, original: { currency: 'BRL', minorUnits: 0 } } : p,
      ),
    },
    s,
    'original',
    null,
  );
  assert.equal(zero.comparison.difference.minorUnits, 4990);
  assert.equal(zero.comparison.percentTenths, null);
  const down = subscriptionPriceChart(
    {
      ...row,
      history: row.history.map((p) =>
        p.on === '2026-10-21' ? { ...p, original: { currency: 'BRL', minorUnits: 2990 } } : p,
      ),
    },
    s,
    'original',
    null,
  );
  assert.equal(down.comparison.difference.minorUnits, -1000);
  assert.equal(down.comparison.percentTenths, -251);
});
test('F11b: moeda incompatível ou precisão inválida não publica gráfico parcial', () => {
  const { s, row } = priceFixture();
  for (const original of [
    { currency: 'USD', minorUnits: 3990 },
    { currency: 'BRL', minorUnits: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    const chart = subscriptionPriceChart(
      { ...row, history: [{ ...row.history[0], original }, row.history[1]] },
      s,
      'original',
      null,
    );
    assert.equal(chart.status, 'unavailable');
    assert.equal(chart.points.length, 0);
  }
});
test('F11b: consulta exclui registro posterior e não avança previsão vencida', () => {
  const { s, row } = priceFixture();
  const chart = subscriptionPriceChart(
    {
      ...row,
      fact: { ...row.fact, nextExpectedOn: '2026-10-01' },
      history: [...row.history, { ...row.history[0], id: 'future', on: '2026-12-01' }],
    },
    s,
    'original',
    null,
  );
  assert.equal(chart.count, 2);
  assert.equal(chart.points.at(-1).on, '2026-10-01');
  const plot = subscriptionPriceGeometry(chart);
  assert.ok(plot.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});
function query(
  s,
  catalogue = initialSubscriptions(s),
  mode = 'original',
  account = 'all',
  rate = DEMO_EXCHANGE_RATE,
) {
  return subscriptionRows(s, catalogue, account, mode, rate);
}

test('D203/D204: três serviços explícitos, equivalente R$109,79 e anual integral, sem duplicar fatura', () => {
  const s = snapshot(),
    before = structuredClone(s),
    rows = query(s),
    summary = subscriptionSummary(rows, s, 'original', DEMO_EXCHANGE_RATE);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.values, [{ minorUnits: 10979, currency: 'BRL' }]);
  assert.equal(summary.next.profile.id, 'sub-conta');
  assert.equal(summary.next.fact.nextExpectedOn, '2026-11-12');
  const annual = rows.find((row) => row.profile.id === 'sub-anual');
  assert.equal(annual.equivalent.minorUnits, 1999);
  assert.equal(annual.amount.minorUnits, 23990);
  assert.equal(annual.fact.nextExpectedOn, '2027-10-20');
  assert.equal(annual.history.length, 1);
  const netflix = rows.find((row) => row.profile.id === 'sub-card');
  assert.deepEqual(
    netflix.history.map((item) => item.amount.minorUnits),
    [4990, 3990],
  );
  assert.deepEqual(
    netflix.history.map((item) => item.invoiceDueOn),
    ['2026-11-10', '2026-10-10'],
  );
  assert.equal(
    rows.reduce((count, row) => count + row.history.length, 0),
    4,
  );
  assert.deepEqual(s, before);
});
test('D206: total de cobranças inclui cartão não pago, sem repetir fatura e sem alterar fatos', () => {
  const s = snapshot(),
    before = structuredClone(s),
    rows = query(s);
  assert.deepEqual(subscriptionChargeTotals(rows, s, 'original', DEMO_EXCHANGE_RATE), {
    values: [{ minorUnits: 36960, currency: 'BRL' }],
    count: 4,
    unavailable: false,
  });
  assert.equal(
    subscriptionChargeTotals(
      rows.filter((row) => row.profile.id === 'sub-card'),
      s,
      'original',
      DEMO_EXCHANGE_RATE,
    ).values[0].minorUnits,
    8980,
  );
  assert.equal(
    subscriptionChargeTotals(rows, s, 'USD', DEMO_EXCHANGE_RATE).values[0].minorUnits,
    7392,
  );
  assert.equal(subscriptionChargeTotals(rows, s, 'USD', null).unavailable, true);
  assert.deepEqual(subscriptionChargeTotals([], s, 'original', null).values, []);
  assert.deepEqual(s, before);
  for (const row of rows)
    for (const charge of row.history)
      charge.original = { minorUnits: Number.MAX_SAFE_INTEGER, currency: 'BRL' };
  const overflow = subscriptionChargeTotals(rows, s, 'original', null);
  assert.equal(overflow.unavailable, true);
  assert.equal(overflow.count, 4);
  assert.deepEqual(overflow.values, []);
});

test('equivalente agregado arredonda só no final, separa moedas e converte o valor exato', () => {
  const s = snapshot(),
    catalogue = initialSubscriptions(s);
  assert.deepEqual(
    subscriptionSummary(query(s, catalogue, 'USD'), s, 'USD', DEMO_EXCHANGE_RATE).values,
    [{ minorUnits: 2196, currency: 'USD' }],
  );
  s.facts.subscriptions.push({
    id: 'sub-us',
    periodicity: 'monthly',
    billingAmount: { minorUnits: 1000, currency: 'USD' },
    nextExpectedOn: '2026-11-01',
  });
  catalogue.services.push({
    ...catalogue.services[0],
    id: 'sub-us',
    payment: { kind: 'account', id: 'demo-u' },
    origin: { kind: 'manual', sourceId: 'test', externalId: null },
  });
  const original = subscriptionSummary(query(s, catalogue), s, 'original', DEMO_EXCHANGE_RATE);
  assert.equal(original.values.length, 2);
  assert.equal(original.values.find((m) => m.currency === 'USD').minorUnits, 1000);
  assert.equal(
    subscriptionSummary(query(s, catalogue, 'USD'), s, 'USD', DEMO_EXCHANGE_RATE).values[0]
      .minorUnits,
    3196,
  );
  for (const fact of s.facts.subscriptions) {
    fact.periodicity = 'annual';
    fact.billingAmount = { minorUnits: 1, currency: fact.billingAmount.currency };
  }
  assert.equal(
    subscriptionSummary(query(s, catalogue), s, 'original', DEMO_EXCHANGE_RATE).values.find(
      (m) => m.currency === 'BRL',
    ).minorUnits,
    0,
  );
  s.facts.subscriptions[0].billingAmount = { minorUnits: 6, currency: 'BRL' };
  s.facts.subscriptions[1].billingAmount = { minorUnits: 6, currency: 'BRL' };
  s.facts.subscriptions[2].billingAmount = { minorUnits: 0, currency: 'BRL' };
  s.facts.subscriptions[3].billingAmount = { minorUnits: 6, currency: 'USD' };
  assert.equal(
    query(s, catalogue, 'BRL').find((row) => row.profile.id === 'sub-us').equivalent.minorUnits,
    3,
  );
  assert.equal(
    subscriptionSummary(query(s, catalogue), s, 'original', DEMO_EXCHANGE_RATE).values.find(
      (m) => m.currency === 'BRL',
    ).minorUnits,
    1,
  );
});
test('conta, ausência de pagamentos e inatividade explícita, sem inferência por nome ou data', () => {
  const s = snapshot(),
    catalogue = initialSubscriptions(s);
  assert.equal(query(s, catalogue, 'original', 'demo-b').length, 0);
  catalogue.services[0].status = 'inactive';
  assert.equal(
    subscriptionSummary(query(s, catalogue), s, 'original', DEMO_EXCHANGE_RATE).count,
    2,
  );
  s.facts.movements = s.facts.movements.filter((item) => item.id !== 'mov-mensal');
  const monthly = query(s, catalogue).find((row) => row.profile.id === 'sub-conta');
  assert.equal(monthly.history.length, 0);
  assert.equal(monthly.profile.status, 'inactive');
  s.facts.subscriptions[1].nextExpectedOn = '2026-01-01';
  assert.equal(
    query(s, catalogue).find((row) => row.profile.id === 'sub-anual').profile.status,
    'active',
  );
});
test('ausência de câmbio e estouro não mostram soma parcial; zero é valor conhecido', () => {
  const s = snapshot();
  assert.equal(
    subscriptionSummary(query(s, undefined, 'USD', 'all', null), s, 'USD', null).unavailable,
    true,
  );
  for (const item of s.facts.subscriptions) item.billingAmount = { minorUnits: 0, currency: 'BRL' };
  assert.equal(
    subscriptionSummary(query(s), s, 'original', DEMO_EXCHANGE_RATE).values[0].minorUnits,
    0,
  );
  s.facts.subscriptions[0].billingAmount = { minorUnits: Number.MAX_SAFE_INTEGER, currency: 'BRL' };
  s.facts.subscriptions[2].billingAmount = { minorUnits: Number.MAX_SAFE_INTEGER, currency: 'BRL' };
  assert.deepEqual(subscriptionSummary(query(s), s, 'original', DEMO_EXCHANGE_RATE).values, []);
});
test('catálogo fechado rejeita origem, conta/moeda, duplicação, identificação e campos arbitrários', () => {
  const s = snapshot();
  for (const change of [
    (c) => c.services.push(c.services[0]),
    (c) => (c.services[0].name = ' '),
    (c) => (c.services[0].payment.id = 'demo-u'),
    (c) => (c.services[0].payment.kind = 'transfer'),
    (c) => (c.services[0].status = 'paused'),
    (c) => (c.services[0].id = 'desconhecida'),
    (c) => (c.services[0].origin.sourceId = ''),
    (c) => (c.sql = 'delete'),
    (c) => (c.version = 2),
  ]) {
    const c = structuredClone(initialSubscriptions(s));
    change(c);
    assert.throws(() => parseSubscriptionCatalogue(c, s));
  }
});
test('layout dinâmico reconcilia catálogo em memória e contrato recusa IDs/áreas/dados inválidos', () => {
  const ids = ['sub-conta', 'sub-anual', 'sub-card'].map(subscriptionCardId);
  const layout = normalizeSubscriptionLayout(defaultCardLayout('finance-subscriptions'), ids),
    before = structuredClone(layout);
  assert.equal(parseCardLayout(layout, 'finance-subscriptions').cards.length, 3);
  const grown = normalizeSubscriptionLayout(layout, [...ids, subscriptionCardId('novo')]);
  assert.deepEqual(grown.cards.slice(0, 3), layout.cards);
  assert.deepEqual(layout, before);
  for (const bad of [
    { ...layout, area: 'finance-general' },
    { ...layout, cards: [{ ...layout.cards[0], id: 'subscription:' }] },
    { ...layout, cards: [layout.cards[0], layout.cards[0]] },
    { ...layout, cards: [{ ...layout.cards[0], rows: 0 }] },
    { ...layout, sql: 'x' },
  ])
    assert.throws(() => parseCardLayout(bad, 'finance-subscriptions'));
});
test('filtro preserva dimensões/ordem dos ocultos ao redimensionar e reorganizar visíveis', () => {
  const ids = ['sub-conta', 'sub-anual', 'sub-card'].map(subscriptionCardId);
  const original = normalizeSubscriptionLayout(defaultCardLayout('finance-subscriptions'), ids),
    before = structuredClone(original);
  const subset = projectCardLayout(original, [ids[0], ids[2]]);
  const changed = resizeCard(reorderCard(subset, ids[2], 0), ids[2], 5, 5, 1500);
  const merged = mergeCardProjection(original, changed);
  assert.equal(merged.cards[0].id, ids[2]);
  assert.equal(merged.cards[2].id, ids[0]);
  assert.deepEqual(merged.cards[1], original.cards[1]);
  assert.equal(merged.cards[0].rows, 5);
  assert.deepEqual(original, before);
  assert.equal(projectCardLayout(original, []).cards.length, 0);
});
