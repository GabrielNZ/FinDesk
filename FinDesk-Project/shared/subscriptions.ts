import type { Origin } from '../domain/finance-facts';

export interface SubscriptionProfile {
  readonly id: string;
  readonly name: string;
  readonly status: 'active' | 'inactive';
  readonly payment: { readonly kind: 'account' | 'card'; readonly id: string };
  readonly origin: Origin;
}
export interface SubscriptionCatalogue {
  readonly version: 1;
  readonly services: readonly SubscriptionProfile[];
}
