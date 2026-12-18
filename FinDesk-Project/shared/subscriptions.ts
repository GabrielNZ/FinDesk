import type { Origin } from '../domain/finance-facts';
import type { DemoSnapshot } from './storage-api';

export interface SubscriptionProfile {
  readonly id: string;
  readonly name: string;
  readonly status: 'active' | 'inactive';
  readonly payment: { readonly kind: 'account' | 'card'; readonly id: string };
  readonly origin: Origin;
  readonly image?: 'local';
}
export interface SubscriptionCatalogue {
  readonly version: 1;
  readonly services: readonly SubscriptionProfile[];
}

export interface CreateSubscription {
  readonly requestId: string;
  readonly name: string;
  readonly accountId: string;
  readonly paymentKind: 'account' | 'card';
  readonly paymentId: string;
  readonly periodicity: 'monthly' | 'annual';
  readonly amountMinor: number;
  readonly nextExpectedOn: string;
  readonly imagePng: string | null;
}
export interface SubscriptionCreated {
  readonly subscriptionId: string;
  readonly snapshot: DemoSnapshot;
  readonly catalogue: SubscriptionCatalogue;
}
