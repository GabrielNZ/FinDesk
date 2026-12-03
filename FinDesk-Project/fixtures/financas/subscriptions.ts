import type { DemoSnapshot } from '../../shared/storage-api';
import type { SubscriptionCatalogue } from '../../shared/subscriptions';

/** Identificação explícita da demonstração; não acrescenta cobranças. */
export function initialSubscriptions(snapshot: DemoSnapshot): SubscriptionCatalogue {
  const profiles: SubscriptionCatalogue['services'] = [
    {
      id: 'sub-conta',
      name: 'Serviço mensal',
      status: 'active',
      payment: { kind: 'account', id: 'demo-a' },
      origin: { kind: 'file', sourceId: 'demo-subscriptions', externalId: 'sub-conta' },
    },
    {
      id: 'sub-anual',
      name: 'Serviço anual',
      status: 'active',
      payment: { kind: 'account', id: 'demo-a' },
      origin: { kind: 'file', sourceId: 'demo-subscriptions', externalId: 'sub-anual' },
    },
    {
      id: 'sub-card',
      name: 'Netflix',
      status: 'active',
      payment: { kind: 'card', id: 'card-demo' },
      origin: { kind: 'file', sourceId: 'demo-subscriptions', externalId: 'sub-card' },
    },
  ];
  return {
    version: 1,
    services: profiles.filter((profile) =>
      snapshot.facts.subscriptions.some((fact) => fact.id === profile.id),
    ),
  };
}
