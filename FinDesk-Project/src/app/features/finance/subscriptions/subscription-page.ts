import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  DestroyRef,
} from '@angular/core';
import { FinanceContext } from '../finance-context.service';
import { CardBoard } from '../cards/card-board';
import { CardLayoutAction } from '../cards/card-layout-action';
import { CARD_LAYOUT_AREA, CardLayoutState } from '../cards/card-layout.service';
import { subscriptionCardId } from '../../../../../application/card-layout';
import {
  parseSubscriptionCatalogue,
  subscriptionRows,
  subscriptionSummary,
  subscriptionChargeTotals,
} from '../../../../../application/subscriptions';
import { formatMoney, formatCivilDate } from '../../../../../application/finance-context';
import { DEMO_EXCHANGE_RATE } from '../../../../../fixtures/financas/demo';
import type { SubscriptionCatalogue } from '../../../../../shared/subscriptions';
import type { FinanceCardId } from '../../../../../shared/card-layout';
import { SubscriptionPriceChartComponent } from './subscription-price-chart';

@Component({
  selector: 'fd-subscription-page',
  imports: [CardBoard, CardLayoutAction, SubscriptionPriceChartComponent],
  providers: [CardLayoutState, { provide: CARD_LAYOUT_AREA, useValue: 'finance-subscriptions' }],
  templateUrl: './subscription-page.html',
  styleUrl: './subscription-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionPage {
  readonly context = inject(FinanceContext);
  readonly layout = inject(CardLayoutState);
  private readonly destroy = inject(DestroyRef);
  private readonly board = viewChild(CardBoard);
  readonly state = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  readonly error = signal('');
  readonly catalogue = signal<SubscriptionCatalogue | null>(null);
  readonly status = signal<'active' | 'inactive' | 'all'>('active');
  readonly frequency = signal<'monthly' | 'annual' | 'all'>('all');
  readonly payment = signal<'account' | 'card' | 'all'>('all');
  readonly selected = signal<FinanceCardId[]>([]);
  readonly summaryRows = computed(() =>
    this.selected().length
      ? this.visible().filter((row) => this.selected().includes(subscriptionCardId(row.profile.id)))
      : this.visible(),
  );
  readonly selectedRows = computed(() =>
    this.selected().flatMap((id) => {
      const row = this.byId().get(id);
      return row ? [row] : [];
    }),
  );
  readonly chargeTotals = computed(() =>
    this.context.snapshot()
      ? subscriptionChargeTotals(
          this.summaryRows(),
          this.context.snapshot()!,
          this.context.currencyMode(),
          DEMO_EXCHANGE_RATE,
        )
      : null,
  );
  readonly money = formatMoney;
  readonly cardId = subscriptionCardId;
  readonly date = formatCivilDate;
  readonly statuses = [
    { id: 'active' as const, label: 'Ativas' },
    { id: 'inactive' as const, label: 'Inativas' },
    { id: 'all' as const, label: 'Todas' },
  ];
  readonly frequencies = [
    { id: 'all' as const, label: 'Todas' },
    { id: 'monthly' as const, label: 'Mensais' },
    { id: 'annual' as const, label: 'Anuais' },
  ];
  readonly payments = [
    { id: 'all' as const, label: 'Todas' },
    { id: 'account' as const, label: 'Conta' },
    { id: 'card' as const, label: 'Cartão' },
  ];
  readonly rows = computed(() => {
    const snapshot = this.context.snapshot(),
      catalogue = this.catalogue();
    return snapshot && catalogue
      ? subscriptionRows(
          snapshot,
          catalogue,
          this.context.accountId(),
          this.context.currencyMode(),
          DEMO_EXCHANGE_RATE,
        )
      : [];
  });
  readonly visible = computed(() =>
    this.rows().filter(
      (row) =>
        (this.status() === 'all' || row.profile.status === this.status()) &&
        (this.frequency() === 'all' || row.fact.periodicity === this.frequency()) &&
        (this.payment() === 'all' || row.profile.payment.kind === this.payment()),
    ),
  );
  readonly ids = computed(() => this.visible().map((row) => subscriptionCardId(row.profile.id)));
  readonly byId = computed(
    () => new Map(this.rows().map((row) => [subscriptionCardId(row.profile.id), row])),
  );
  readonly titles = computed(() =>
    Object.fromEntries(
      (this.catalogue()?.services ?? []).map((item) => [subscriptionCardId(item.id), item.name]),
    ),
  );
  readonly summary = computed(() =>
    this.context.snapshot()
      ? subscriptionSummary(
          this.summaryRows(),
          this.context.snapshot()!,
          this.context.currencyMode(),
          DEMO_EXCHANGE_RATE,
        )
      : null,
  );
  constructor() {
    effect(() => {
      if (this.context.snapshot() && this.state() === 'idle') untracked(() => void this.load());
    });
    effect(() => {
      const focused = this.layout.focused(),
        ids = this.ids();
      if (focused && !ids.includes(focused)) untracked(() => this.board()?.toggleFocus(focused));
      const selected = this.selected();
      if (selected.some((id) => !ids.includes(id)))
        untracked(() => this.selected.set(selected.filter((id) => ids.includes(id))));
    });
  }
  async load() {
    if (this.state() === 'loading') return;
    this.state.set('loading');
    this.error.set('');
    try {
      const result = await window.finDesk!.storage.getSubscriptionCatalogue();
      if (this.destroy.destroyed) return;
      if (!result.ok) throw new Error(result.error.message);
      const catalogue = parseSubscriptionCatalogue(result.value, this.context.snapshot()!);
      this.catalogue.set(catalogue);
      this.layout.subscriptionIds.set(
        catalogue.services.map((item) => subscriptionCardId(item.id)),
      );
      await this.layout.load();
      if (!this.destroy.destroyed) this.state.set('ready');
    } catch (error) {
      if (this.destroy.destroyed) return;
      this.error.set(
        error instanceof Error ? error.message : 'Não foi possível carregar as assinaturas.',
      );
      this.state.set('failed');
    }
  }
  toggle(id: FinanceCardId) {
    this.board()?.toggleFocus(id);
  }
  select(id: FinanceCardId) {
    this.selected.update((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }
  restoreFilters() {
    this.status.set('active');
    this.frequency.set('all');
    this.payment.set('all');
    this.selected.set([]);
  }
}
