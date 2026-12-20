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
  type ElementRef,
  type WritableSignal,
} from '@angular/core';
import { FinanceContext } from '../finance-context.service';
import { CardBoard } from '../cards/card-board';
import { CardLayoutAction } from '../cards/card-layout-action';
import { CARD_LAYOUT_AREA, CardLayoutState } from '../cards/card-layout.service';
import { subscriptionCardId } from '../../../../../application/card-layout';
import {
  type SubscriptionRow,
  parseSubscriptionCatalogue,
  subscriptionRows,
  subscriptionSummary,
  subscriptionChargeTotals,
} from '../../../../../application/subscriptions';
import { formatMoney, formatCivilDate } from '../../../../../application/finance-context';
import { DEMO_EXCHANGE_RATE } from '../../../../../fixtures/financas/demo';
import type { SubscriptionCatalogue } from '../../../../../shared/subscriptions';
import type { FinanceCardId } from '../../../../../shared/card-layout';
import type { SubscriptionCreated } from '../../../../../shared/subscriptions';
import { normalizeSubscriptionLayout } from '../../../../../application/card-layout';
import { canEditSubscription } from '../../../../../application/subscription-creation';
import { SubscriptionForm } from './subscription-form';
import { SubscriptionPriceChartComponent } from './subscription-price-chart';

@Component({
  selector: 'fd-subscription-page',
  imports: [CardBoard, CardLayoutAction, SubscriptionPriceChartComponent, SubscriptionForm],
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
  private readonly filterPanel = viewChild<ElementRef<HTMLElement>>('filterPanel');
  private readonly filterTrigger = viewChild<ElementRef<HTMLButtonElement>>('filterTrigger');
  readonly filtersOpen = signal(false);
  readonly state = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  readonly error = signal('');
  readonly catalogue = signal<SubscriptionCatalogue | null>(null);
  readonly canEdit = canEditSubscription;
  readonly editor = signal<SubscriptionRow | 'create' | null>(null);
  readonly editing = computed(() => {
    const row = this.editor();
    return row === 'create' ? null : row;
  });
  readonly edited = signal(false);
  readonly images = signal<Record<string, string | null>>({});
  private readonly requestedImages = new Map<string, number>();
  readonly savedId = signal<string | null>(null);
  readonly returnQuery = signal<{
    account: string;
    period: ReturnType<FinanceContext['periodMode']>;
    month: ReturnType<FinanceContext['month']>;
    currency: ReturnType<FinanceContext['currencyMode']>;
    status: readonly ('active' | 'inactive')[];
    frequency: readonly ('monthly' | 'annual')[];
    payment: readonly ('account' | 'card')[];
    selected: FinanceCardId[];
  } | null>(null);
  readonly initials = (name: string) =>
    name
      .trim()
      .split(/\s+/u)
      .slice(0, 2)
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toLocaleUpperCase('pt-BR');
  readonly savedVisible = computed(() =>
    this.visible().some((row) => row.profile.id === this.savedId()),
  );
  readonly status = signal<readonly ('active' | 'inactive')[]>(['active']);
  readonly allStatuses = ['active', 'inactive'] as const;
  readonly allFrequencies = ['monthly', 'annual'] as const;
  readonly allPayments = ['account', 'card'] as const;
  readonly frequency = signal<readonly ('monthly' | 'annual')[]>(this.allFrequencies);
  readonly payment = signal<readonly ('account' | 'card')[]>(this.allPayments);
  readonly activeFilterGroups = computed(
    () =>
      [this.status(), this.frequency(), this.payment()].filter((group) => group.length === 1)
        .length,
  );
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
  ];
  readonly frequencies = [
    { id: 'monthly' as const, label: 'Mensais' },
    { id: 'annual' as const, label: 'Anuais' },
  ];
  readonly payments = [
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
        (!this.status().length || this.status().includes(row.profile.status)) &&
        (!this.frequency().length || this.frequency().includes(row.fact.periodicity)) &&
        (!this.payment().length || this.payment().includes(row.profile.payment.kind)),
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
    effect((cleanup) => {
      if (!this.filtersOpen()) return;
      const close = () => this.closeFilters();
      window.addEventListener('scroll', close, true);
      window.addEventListener('resize', close);
      cleanup(() => {
        window.removeEventListener('scroll', close, true);
        window.removeEventListener('resize', close);
      });
    });
    effect(() => {
      const services = this.catalogue()?.services ?? [];
      untracked(() => {
        for (const service of services) {
          const revision = service.revision ?? 0;
          if (this.requestedImages.get(service.id) === revision) continue;
          this.requestedImages.set(service.id, revision);
          if (service.image) void this.loadImage(service.id, revision);
          else if (this.images()[service.id])
            this.images.update((images) => ({ ...images, [service.id]: null }));
        }
      });
    });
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
  private async loadImage(id: string, revision: number) {
    let source: string | null = null;
    try {
      const result = await window.finDesk!.storage.getSubscriptionImage(id);
      if (result.ok && result.value) source = 'data:image/png;base64,' + result.value;
    } catch {
      // A falha de leitura não remove a imagem salva.
    }
    if (!this.destroy.destroyed && this.requestedImages.get(id) === revision)
      this.images.update((images) => ({ ...images, [id]: source }));
  }
  async load(refresh = false) {
    if (this.state() === 'loading') return;
    this.state.set('loading');
    this.error.set('');
    try {
      if (refresh) {
        const demo = await window.finDesk!.storage.getDemo();
        if (this.destroy.destroyed) return;
        if (!demo.ok) throw new Error(demo.error.message);
        this.context.snapshot.set(demo.value);
      }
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
  openForm(row?: SubscriptionRow) {
    if (this.editor() || (row && !this.canEdit(row.profile))) return;
    this.closeFilters();
    const focused = this.layout.focused();
    if (focused && !row) this.board()?.toggleFocus(focused);
    this.editor.set(row ?? 'create');
  }
  async closeForm(refresh = false) {
    const id = this.editing()?.profile.id;
    this.editor.set(null);
    if (refresh) await this.load(true);
    requestAnimationFrame(() => {
      if (this.destroy.destroyed || this.editor()) return;
      const page = document.querySelector('fd-subscription-page');
      const button =
        id &&
        page?.querySelector<HTMLButtonElement>(`[data-subscription-id="${id}"] .service-edit`);
      if (button) {
        button.focus();
        return;
      }
      const view = page?.querySelector<HTMLButtonElement>('.view-subscription');
      if (id && view) view.focus();
      else
        page?.querySelector<HTMLButtonElement>('.add-subscription')?.focus({ preventScroll: true });
    });
  }
  saved(result: SubscriptionCreated) {
    this.edited.set(!!this.editing());
    this.context.snapshot.set(result.snapshot);
    this.catalogue.set(parseSubscriptionCatalogue(result.catalogue, result.snapshot));
    if (!this.edited()) {
      const ids = result.catalogue.services.map((item) => subscriptionCardId(item.id));
      this.layout.subscriptionIds.set(ids);
      this.layout.layout.set(normalizeSubscriptionLayout(this.layout.layout(), ids));
    }
    this.savedId.set(result.subscriptionId);
    void this.closeForm();
  }
  viewSaved() {
    const id = this.savedId(),
      row = this.catalogue()?.services.find((item) => item.id === id);
    if (!row) return;
    if (!this.returnQuery())
      this.returnQuery.set({
        account: this.context.accountId(),
        period: this.context.periodMode(),
        month: this.context.month(),
        currency: this.context.currencyMode(),
        status: this.status(),
        frequency: this.frequency(),
        payment: this.payment(),
        selected: [...this.selected()],
      });
    const card = this.context.snapshot()!.facts.cards.find((item) => item.id === row.payment.id);
    this.context.selectAccount(row.payment.kind === 'card' ? card!.accountId : row.payment.id);
    this.status.set(this.allStatuses);
    this.frequency.set(this.allFrequencies);
    this.payment.set(this.allPayments);
    this.selected.set([subscriptionCardId(row.id)]);
  }
  returnToQuery() {
    const query = this.returnQuery();
    if (!query) return;
    this.context.selectAccount(query.account);
    this.context.month.set(query.month);
    this.context.selectPeriodMode(query.period);
    this.context.selectCurrency(query.currency);
    this.status.set(query.status);
    this.frequency.set(query.frequency);
    this.payment.set(query.payment);
    this.selected.set(query.selected);
    this.returnQuery.set(null);
  }
  select(id: FinanceCardId) {
    this.selected.update((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }
  restoreFilters() {
    this.status.set(['active']);
    this.frequency.set(this.allFrequencies);
    this.payment.set(this.allPayments);
    this.selected.set([]);
  }
  toggleChoice<T extends string>(
    state: WritableSignal<readonly T[]>,
    id: T,
    event: Event,
    all: readonly T[],
  ) {
    const input = event.target as HTMLInputElement,
      checked = input.checked;
    state.update((values) => {
      const next = checked ? [...new Set([...values, id])] : values.filter((value) => value !== id);
      return next.length ? next : all;
    });
    input.checked = state().includes(id);
  }
  filterToggled(event: Event) {
    const open = (event as ToggleEvent).newState === 'open';
    this.filtersOpen.set(open);
    if (!open) return;
    const panel = this.filterPanel()!.nativeElement,
      trigger = this.filterTrigger()!.nativeElement;
    const rect = trigger.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - panel.offsetWidth - 8, rect.left))}px`;
    const below = rect.bottom + 8,
      above = rect.top - panel.offsetHeight - 8;
    const top = below + panel.offsetHeight > window.innerHeight - 8 && above >= 8 ? above : below;
    panel.style.top = `${Math.max(8, Math.min(window.innerHeight - panel.offsetHeight - 8, top))}px`;
  }
  closeFilters(event?: Event) {
    const panel = this.filterPanel()?.nativeElement;
    if (!panel?.matches(':popover-open')) return;
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    panel.hidePopover();
    if (event) this.filterTrigger()?.nativeElement.focus({ preventScroll: true });
  }
  filterBlur(event: FocusEvent) {
    if (
      event.relatedTarget instanceof Node &&
      !this.filterPanel()?.nativeElement.contains(event.relatedTarget) &&
      event.relatedTarget !== this.filterTrigger()?.nativeElement
    )
      this.closeFilters();
  }
}
