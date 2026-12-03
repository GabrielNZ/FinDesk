import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const require = createRequire(import.meta.url);
const { DemoStore } = require('../../out/desktop/storage/store.js');
const { StorageClient } = require('../../out/desktop/storage/client.js');
const { validateRequest } = require('../../out/desktop/storage/contracts.js');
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
test('F11a: migração 11→12 acrescenta apenas catálogo, preservando fatos/preferências e reabertura', async (t) => {
  const root = await temporary(t);
  let store = new DemoStore(root);
  const before = store.readDemo(),
    preferences = store.readPreferences();
  store.close();
  const db = new DatabaseSync(join(root, 'demo.sqlite'));
  const bytes = db.prepare('SELECT payload FROM demo_state').get().payload;
  db.exec('DROP TABLE subscription_catalogue; PRAGMA user_version=11');
  db.close();
  store = new DemoStore(root);
  try {
    assert.equal(store.info().schemaVersion, 12);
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
    db.exec('DROP TABLE subscription_catalogue; PRAGMA user_version=11');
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
