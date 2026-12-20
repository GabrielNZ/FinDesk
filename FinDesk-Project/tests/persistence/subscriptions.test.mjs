import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { subscriptionImage } from '../fixtures/subscription-image.mjs';
import { randomUUID } from 'node:crypto';
const require = createRequire(import.meta.url);
const { DemoStore } = require('../../out/desktop/storage/store.js');
const { StorageClient } = require('../../out/desktop/storage/client.js');
const { validateRequest } = require('../../out/desktop/storage/contracts.js');
const { subscriptionPng } = require('../../out/desktop/storage/subscription-image.js');
const {
  defaultCardLayout,
  normalizeSubscriptionLayout,
  subscriptionCardId,
} = require('../../out/application/card-layout.js');
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'findesk-subscriptions-'));
  t.after(async () => {
    if (
      dirname(resolve(root)) !== resolve(tmpdir()) ||
      !basename(root).startsWith('findesk-subscriptions-')
    )
      throw Error('Perfil inválido');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  return root;
}
function layout(store) {
  return normalizeSubscriptionLayout(
    defaultCardLayout('finance-subscriptions'),
    store.readSubscriptionCatalogue().services.map((item) => subscriptionCardId(item.id)),
  );
}

const newSubscription = (patch = {}) => ({
  requestId: randomUUID(),
  name: 'Aplicativo local',
  accountId: 'demo-a',
  paymentKind: 'account',
  paymentId: 'demo-a',
  periodicity: 'monthly',
  amountMinor: 2990,
  nextExpectedOn: '2026-11-01',
  imagePng: subscriptionImage().toString('base64'),
  ...patch,
});
test('F11c: escrita atômica, repetição, imagem independente, reabertura e restauração preservam preferências/layout', async (t) => {
  const root = await temporary(t);
  let store = new DemoStore(root);
  const before = store.readDemo(),
    saved = layout(store),
    prefs = store.readPreferences();
  store.saveSubscriptionCardsLayout(saved);
  const input = newSubscription(),
    result = store.createSubscription(input);
  assert.equal(result.catalogue.services.length, 4);
  assert.equal(result.catalogue.services.at(-1).image, 'local');
  assert.deepEqual(store.createSubscription(input), result);
  assert.throws(() => store.createSubscription({ ...input, name: 'Outro' }));
  assert.deepEqual(result.snapshot.facts.movements, before.facts.movements);
  assert.equal(store.readSubscriptionImage(result.subscriptionId), input.imagePng);
  assert.deepEqual(store.readSubscriptionCardsLayout(), saved);
  store.close();
  store = new DemoStore(root);
  try {
    assert.equal(store.readSubscriptionImage(result.subscriptionId), input.imagePng);
    assert.deepEqual(store.createSubscription(input), result);
    store.restoreDemo();
    assert.equal(store.readSubscriptionCatalogue().services.length, 3);
    assert.deepEqual(store.readPreferences(), prefs);
    assert.deepEqual(store.readSubscriptionCardsLayout(), saved);
    assert.throws(() => store.readSubscriptionImage(result.subscriptionId));
    const db = new DatabaseSync(join(root, 'demo.sqlite'));
    try {
      assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_images').get().n, 0);
      assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_requests').get().n, 0);
    } finally {
      db.close();
    }
  } finally {
    store.close();
  }
});
test('F11c: falha no recibo reverte fato/catálogo/imagem, PNG inválido e IPC arbitrário são recusados', async (t) => {
  const root = await temporary(t),
    store = new DemoStore(root),
    db = new DatabaseSync(join(root, 'demo.sqlite'));
  try {
    const before = store.readDemo(),
      catalogue = store.readSubscriptionCatalogue();
    db.exec(
      "CREATE TRIGGER fail_subscription BEFORE INSERT ON subscription_requests BEGIN SELECT RAISE(ABORT,'teste'); END",
    );
    assert.throws(() => store.createSubscription(newSubscription()));
    assert.deepEqual(store.readDemo(), before);
    assert.deepEqual(store.readSubscriptionCatalogue(), catalogue);
    assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_images').get().n, 0);
    db.exec('DROP TRIGGER fail_subscription');
    const corrupted = subscriptionImage();
    corrupted[35] ^= 1;
    for (const image of [
      corrupted.toString('base64'),
      subscriptionImage(513, 1).toString('base64'),
      'iVBORw0KGgoAAAAA',
    ])
      assert.throws(() => store.createSubscription(newSubscription({ imagePng: image })));
    assert.throws(() => store.readSubscriptionImage('../demo.sqlite'));
    assert.throws(() =>
      validateRequest({
        id: 1,
        operation: 'create-subscription',
        payload: { ...newSubscription(), path: 'C:\\secret' },
      }),
    );
    assert.ok(subscriptionPng(subscriptionImage().toString('base64')).length > 0);
  } finally {
    db.close();
    store.close();
  }
});
test('F11c: migração 12→13 não reescreve dados e worker cria/lê imagem com contrato restrito', async (t) => {
  const root = await temporary(t);
  const store = new DemoStore(root);
  const before = store.readDemo();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  const bytes = db.prepare('SELECT payload FROM subscription_catalogue').get().payload;
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; PRAGMA user_version=12',
  );
  db.close();
  const client = new StorageClient(root);
  try {
    assert.equal((await client.ready).ok, true);
    assert.deepEqual((await client.getDemo()).value, before);
    const check = new DatabaseSync(join(root, 'demo.sqlite'));
    try {
      assert.equal(
        check.prepare('SELECT payload FROM subscription_catalogue').get().payload,
        bytes,
      );
    } finally {
      check.close();
    }
    const input = newSubscription(),
      result = await client.createSubscription(input);
    assert.equal(result.ok, true);
    assert.equal(
      (await client.getSubscriptionImage(result.value.subscriptionId)).value,
      input.imagePng,
    );
    assert.equal(
      (await client.createSubscription(input)).value.subscriptionId,
      result.value.subscriptionId,
    );
    assert.equal((await client.createSubscription({ ...input, imagePng: 'bad' })).ok, false);
  } finally {
    await client.close();
  }
});

function editSubscription(created, patch = {}) {
  const profile = created.catalogue.services.find((item) => item.id === created.subscriptionId);
  return newSubscription({
    subscriptionId: created.subscriptionId,
    expectedRevision: profile.revision ?? 0,
    imageAction: 'keep',
    imagePng: null,
    name: 'Plano anual',
    amountMinor: 24000,
    periodicity: 'annual',
    nextExpectedOn: '2027-01-02',
    accountId: 'demo-b',
    paymentId: 'demo-b',
    ...patch,
  });
}
test('F11d: altera o mesmo serviço e mantém imagem, origem, demais fatos e recibo de cadastro', async (t) => {
  const root = await temporary(t);
  const store = new DemoStore(root);
  try {
    const input = newSubscription(),
      created = store.createSubscription(input);
    const request = editSubscription(created);
    const result = store.editSubscription(request);
    assert.equal(result.subscriptionId, created.subscriptionId);
    assert.deepEqual(store.readSubscriptionCatalogue().services.at(-1), {
      ...created.catalogue.services.at(-1),
      name: 'Plano anual',
      revision: 1,
      payment: { kind: 'account', id: 'demo-b' },
    });
    const expected = structuredClone(created.snapshot);
    Object.assign(expected.facts.subscriptions.at(-1), {
      periodicity: 'annual',
      billingAmount: { currency: 'BRL', minorUnits: 24000 },
      nextExpectedOn: '2027-01-02',
    });
    assert.deepEqual(store.readDemo(), expected);
    assert.equal(store.readSubscriptionImage(result.subscriptionId), input.imagePng);
    assert.deepEqual(store.editSubscription(request), result);
    assert.deepEqual(store.createSubscription(input), result);
  } finally {
    store.close();
  }
});
test('F11d: migra o cadastro 13, troca e remove imagem, rejeita edição antiga e restaura a demo', async (t) => {
  const root = await temporary(t);
  let store = new DemoStore(root);
  const input = newSubscription(),
    created = store.createSubscription(input),
    id = created.subscriptionId;
  const prefs = store.readPreferences(),
    saved = layout(store);
  store.saveSubscriptionCardsLayout(saved);
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  try {
    db.exec('DROP TABLE subscription_edits; PRAGMA user_version=13');
    store = new DemoStore(root);
    assert.deepEqual(store.readSubscriptionCatalogue(), created.catalogue);
    const change = editSubscription(created, {
      imageAction: 'replace',
      imagePng: subscriptionImage(5, 4).toString('base64'),
      accountId: 'demo-a',
      paymentKind: 'card',
      paymentId: 'card-demo',
    });
    const changed = store.editSubscription(change);
    assert.deepEqual(changed.catalogue.services.at(-1).payment, { kind: 'card', id: 'card-demo' });
    store.close();
    store = new DemoStore(root);
    assert.equal(store.readSubscriptionImage(id), change.imagePng);
    const revert = editSubscription(changed, {
      ...input,
      requestId: randomUUID(),
      imageAction: 'replace',
    });
    const reverted = store.editSubscription(revert);
    assert.throws(() => store.editSubscription(editSubscription(created)), {
      code: 'subscription-conflict',
    });
    assert.throws(() => store.editSubscription({ ...change, name: 'Outro' }), {
      code: 'invalid-request',
    });
    assert.deepEqual(store.editSubscription(change), reverted);
    assert.equal(store.readSubscriptionImage(id), input.imagePng);
    const remove = editSubscription(reverted, { imageAction: 'remove' });
    db.exec(
      "CREATE TRIGGER fail_edit BEFORE INSERT ON subscription_edits BEGIN SELECT RAISE(ABORT,'teste'); END",
    );
    assert.throws(() => store.editSubscription(remove));
    assert.deepEqual(store.readDemo(), reverted.snapshot);
    assert.deepEqual(store.readSubscriptionCatalogue(), reverted.catalogue);
    assert.equal(store.readSubscriptionImage(id), input.imagePng);
    db.exec('DROP TRIGGER fail_edit');
    store.editSubscription(remove);
    assert.equal(store.readSubscriptionImage(id), null);
    assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_images').get().n, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_edits').get().n, 3);
    store.restoreDemo();
    assert.equal(db.prepare('SELECT count(*) AS n FROM subscription_edits').get().n, 0);
    assert.deepEqual(store.readPreferences(), prefs);
    assert.deepEqual(store.readSubscriptionCardsLayout(), saved);
    assert.throws(() => store.editSubscription(remove));
  } finally {
    store.close();
    db.close();
  }
});

test('F11d: worker restringe edição a manuais, moeda, cartão, data e imagem válidos', async (t) => {
  const root = await temporary(t),
    client = new StorageClient(root);
  try {
    const created = (await client.createSubscription(newSubscription())).value;
    const request = editSubscription(created);
    for (const patch of [
      { subscriptionId: 'sub-conta' },
      { subscriptionId: 'ausente' },
      { accountId: 'demo-u', paymentId: 'demo-u' },
      { paymentKind: 'card', paymentId: 'card-demo' },
      { amountMinor: 0 },
      { amountMinor: 1.5 },
      { nextExpectedOn: '2026-10-28' },
      { expectedRevision: -1 },
      { imageAction: 'replace' },
      { imageAction: 'remove', imagePng: subscriptionImage().toString('base64') },
      { imageAction: 'replace', imagePng: 'iVBORw0KGgoAAAAA' },
      { path: 'local' },
      { status: 'inactive' },
    ]) {
      const result = await client.editSubscription({ ...request, ...patch });
      assert.equal(result.ok, false, JSON.stringify(patch));
    }
    assert.deepEqual((await client.getDemo()).value, created.snapshot);
    assert.deepEqual((await client.getSubscriptionCatalogue()).value, created.catalogue);
    assert.equal((await client.editSubscription(request)).ok, true);
    assert.equal(
      (await client.editSubscription(editSubscription(created))).error.code,
      'subscription-conflict',
    );
  } finally {
    await client.close();
  }
});

test('F11a: migração 11→12 acrescenta apenas catálogo, preservando fatos/preferências e reabertura', async (t) => {
  const root = await temporary(t);
  let store = new DemoStore(root);
  const before = store.readDemo(),
    preferences = store.readPreferences();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  const bytes = db.prepare('SELECT payload FROM demo_state').get().payload;
  db.exec(
    'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; PRAGMA user_version=11',
  );
  db.close();
  store = new DemoStore(root);
  try {
    assert.equal(store.info().schemaVersion, 14);
    assert.equal(store.readSubscriptionCatalogue().services.length, 3);
    assert.deepEqual(store.readDemo(), before);
    assert.deepEqual(store.readPreferences(), preferences);
    const check = new DatabaseSync(join(root, 'demo.sqlite'));
    try {
      assert.equal(check.prepare('SELECT payload FROM demo_state').get().payload, bytes);
    } finally {
      check.close();
    }
  } finally {
    store.close();
  }
  const reopened = new DemoStore(root);
  try {
    assert.deepEqual(reopened.readDemo(), before);
    assert.equal(reopened.readSubscriptionCatalogue().services.length, 3);
  } finally {
    reopened.close();
  }
});
test('F11a: namespace separado, contrato fechado, restauração preserva layout e rollback é atômico', async (t) => {
  const root = await temporary(t),
    store = new DemoStore(root),
    db = new DatabaseSync(join(root, 'demo.sqlite'));
  try {
    const before = store.readDemo(),
      general = defaultCardLayout(),
      customized = layout(store);
    customized.cards[0].rows = 5;
    store.saveCardLayout(general);
    store.saveSubscriptionCardsLayout(customized);
    assert.deepEqual(store.readCardLayout(), general);
    assert.deepEqual(store.readSubscriptionCardsLayout(), customized);
    assert.throws(() =>
      store.saveSubscriptionCardsLayout({ ...customized, cards: customized.cards.slice(0, 1) }),
    );
    assert.throws(() =>
      store.saveSubscriptionCardsLayout({
        ...customized,
        cards: [
          ...customized.cards.slice(1),
          { ...customized.cards[0], id: 'subscription:unknown' },
        ],
      }),
    );
    db.exec(
      "CREATE TRIGGER fail_profiles BEFORE UPDATE ON subscription_catalogue BEGIN SELECT RAISE(ABORT,'falha simulada'); END",
    );
    assert.throws(() => store.restoreDemo());
    assert.deepEqual(store.readDemo(), before);
    db.exec('DROP TRIGGER fail_profiles');
    store.restoreDemo();
    assert.deepEqual(store.readSubscriptionCardsLayout(), customized);
    assert.deepEqual(store.readCardLayout(), general);
    db.prepare('UPDATE subscription_catalogue SET payload=?').run(
      JSON.stringify({ version: 2, services: [] }),
    );
    assert.throws(() => store.readSubscriptionCatalogue(), { code: 'incompatible' });
    assert.equal(
      JSON.parse(db.prepare('SELECT payload FROM subscription_catalogue').get().payload).version,
      2,
    );
  } finally {
    db.close();
    store.close();
  }
});
test('F11a: falha na migração não avança schema nem conserva catálogo parcial', async (t) => {
  const root = await temporary(t);
  const store = new DemoStore(root);
  const snapshot = store.readDemo();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  try {
    db.exec(
      'DROP TABLE subscription_edits; DROP TABLE subscription_images; DROP TABLE subscription_requests; DROP TABLE subscription_catalogue; PRAGMA user_version=11',
    );
    snapshot.facts.subscriptions[0].billingAmount.currency = 'EUR';
    db.prepare('UPDATE demo_state SET payload=?').run(JSON.stringify(snapshot));
    assert.throws(() => new DemoStore(root));
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 11);
    assert.equal(
      db
        .prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='subscription_catalogue'")
        .get().n,
      0,
    );
  } finally {
    db.close();
  }
});
test('F11a: worker somente leitura de catálogo e ponte de layout restrita', async (t) => {
  const root = await temporary(t),
    client = new StorageClient(root);
  try {
    assert.equal((await client.ready).ok, true);
    const catalogue = await client.getSubscriptionCatalogue();
    assert.equal(catalogue.ok, true);
    const value = normalizeSubscriptionLayout(
      defaultCardLayout('finance-subscriptions'),
      catalogue.value.services.map((item) => subscriptionCardId(item.id)),
    );
    const before = await client.getDemo();
    assert.equal((await client.saveSubscriptionCardsLayout(value)).ok, true);
    assert.deepEqual(await client.getDemo(), before);
    assert.deepEqual((await client.getSubscriptionCardsLayout()).value, value);
    for (const request of [
      { id: 1, operation: 'read-subscription-catalogue', payload: {} },
      { id: 1, operation: 'save-subscription-cards-layout', payload: defaultCardLayout() },
      { id: 1, operation: 'save-subscription-catalogue', payload: {} },
    ])
      assert.throws(() => validateRequest(request));
  } finally {
    await client.close();
  }
});
