import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FinanceContext } from '../finance-context.service';
import { CardBoard } from '../cards/card-board';
import { CardLayoutAction } from '../cards/card-layout-action';
import { CARD_LAYOUT_AREA, CardLayoutState } from '../cards/card-layout.service';
import { CommitmentDetail } from './commitment-detail';
import { CategoryStore } from '../statement/category-store.service';
import { commitmentPeriod } from '../../../../../application/commitment-period';
import {
  commitments,
  commitmentAmount,
  commitmentTotals,
  commitmentStatus,
  type CommitmentFilter,
  type CommitmentRow,
} from '../../../../../application/commitments';
import { formatMoney } from '../../../../../application/finance-context';
import { DEMO_EXCHANGE_RATE } from '../../../../../fixtures/financas/demo';
import type { Money } from '../../../../../domain/money';
import { commitmentCalendar } from '../../../../../application/commitment-calendar';
import {
  DEFAULT_COMMITMENT_PREFERENCES,
  parseCommitmentPreferences,
} from '../../../../../application/commitment-preferences';
import { formatCivilDate, moveCalendarMonth } from '../../../../../application/finance-context';
import {
  adjacentCivilDate,
  calendarMonth,
  civilDate,
  containsDate,
  type CivilDate,
} from '../../../../../domain/civil-date';
import type { CommitmentPreferences } from '../../../../../shared/commitments';
@Component({
  selector: 'fd-commitment-page',
  imports: [CardBoard, CardLayoutAction, CommitmentDetail],
  providers: [CardLayoutState, { provide: CARD_LAYOUT_AREA, useValue: 'finance-commitments' }],
  templateUrl: './commitment-page.html',
  styleUrl: './commitment-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommitmentPage {
  readonly context = inject(FinanceContext);
  readonly layout = inject(CardLayoutState);
  readonly catalogue = inject(CategoryStore);
  private readonly calendarGrid = viewChild<ElementRef<HTMLElement>>('calendarGrid');
  readonly daySlots = signal(4);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly preferences = signal(DEFAULT_COMMITMENT_PREFERENCES);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  private queue: Promise<void> = Promise.resolve();
  private revision = 0;
  readonly filter = signal<CommitmentFilter>('all');
  readonly day = signal<CivilDate | null>(null);
  readonly pendingId = signal<string | null>(null);
  readonly itemIndex = signal(0);
  readonly month = signal<CivilDate | null>(null);
  readonly calendarFocus = signal<CivilDate | null>(null);
  readonly historyTarget = signal<{
    seriesId: string;
    dueOn: CivilDate;
    returnMonth: CivilDate;
  } | null>(null);
  readonly date = formatCivilDate;
  readonly filters = [
    { value: 'all' as const, label: 'Todos' },
    { value: 'upcoming' as const, label: 'A vencer' },
    { value: 'overdue' as const, label: 'Vencidos' },
    { value: 'paid' as const, label: 'Pagos' },
  ];
  readonly views = [
    { value: 'list' as const, label: 'Detalhes' },
    { value: 'calendar' as const, label: 'Calendário' },
    { value: 'split' as const, label: 'Lado a lado' },
  ];
  private readonly periodMode = computed(() => this.preferences().period);
  readonly range = computed(() => {
    const snapshot = this.context.snapshot();
    return snapshot
      ? commitmentPeriod(this.periodMode(), this.context.range(), snapshot.asOf)
      : null;
  });
  readonly query = computed(() => {
    const snapshot = this.context.snapshot();
    return snapshot
      ? commitments(snapshot, this.context.accountId(), this.range(), this.filter(), this.day())
      : null;
  });
  readonly historySeries = computed(
    () =>
      this.context
        .snapshot()
        ?.facts.commitmentSeries?.find((series) => series.id === this.historyTarget()?.seriesId) ??
      null,
  );
  readonly historyRow = computed<CommitmentRow | null>(() => {
    const series = this.historySeries();
    const record = series?.priorHistory.find((item) => item.dueOn === this.historyTarget()?.dueOn);
    const account = this.context
      .snapshot()
      ?.facts.accounts.find((item) => item.id === series?.accountId);
    if (!series || !record || !account) return null;
    return {
      id: `history:${record.id}`,
      name: series.destination,
      accountId: series.accountId,
      dueOn: record.dueOn,
      amount: record.amount,
      currency: account.openingBalance.currency,
      partial: false,
      status: record.paidOn ? 'paid' : 'overdue',
      origin: record.origin,
      payment: null,
      invoice: null,
      occurrence: null,
    };
  });
  readonly cells = computed(() =>
    this.month() && this.range()
      ? commitmentCalendar(
          this.month()!,
          this.historyTarget()
            ? { start: this.historyTarget()!.dueOn, end: this.historyTarget()!.dueOn }
            : this.range()!,
          this.historyTarget()
            ? this.historyRow()
              ? [this.historyRow()!]
              : []
            : (this.query()?.periodRows ?? []),
        )
      : [],
  );
  readonly selectedRows = computed(() =>
    this.historyTarget() !== null
      ? this.historyRow()
        ? [this.historyRow()!]
        : []
      : this.pendingId() !== null
        ? (this.query()?.previous.filter((row) => row.id === this.pendingId()) ?? [])
        : this.day() !== null
          ? (this.query()?.rows ?? [])
          : [],
  );
  readonly selectedIndex = computed(() =>
    Math.min(this.itemIndex(), Math.max(0, this.selectedRows().length - 1)),
  );
  readonly selected = computed(() => this.selectedRows()[this.selectedIndex()] ?? null);
  readonly previousTotal = computed(() =>
    commitmentTotals(
      this.query()?.previous ?? [],
      this.context.currencyMode(),
      this.context.snapshot()!.asOf,
      DEMO_EXCHANGE_RATE,
    ),
  );
  readonly periodTotal = computed(() =>
    commitmentTotals(
      this.query()?.periodRows ?? [],
      this.context.currencyMode(),
      this.context.snapshot()!.asOf,
      DEMO_EXCHANGE_RATE,
    ),
  );
  readonly money = (value: Money | null) => (value ? formatMoney(value) : 'Valor não informado');
  amount(row: CommitmentRow) {
    return this.money(
      commitmentAmount(
        row,
        this.context.currencyMode(),
        this.context.snapshot()!.asOf,
        DEMO_EXCHANGE_RATE,
      ),
    );
  }
  status(row: CommitmentRow) {
    return commitmentStatus(row, this.context.snapshot()!.asOf);
  }
  dayRows(on: CivilDate): readonly CommitmentRow[] {
    if (this.historyTarget()) return this.historyRow()?.dueOn === on ? [this.historyRow()!] : [];
    return this.query()?.periodRows.filter((row) => row.dueOn === on) ?? [];
  }
  visibleDayRows(on: CivilDate): readonly CommitmentRow[] {
    const rows = this.dayRows(on);
    return rows.slice(0, rows.length > this.daySlots() ? this.daySlots() - 1 : this.daySlots());
  }
  hiddenDayRows(on: CivilDate): number {
    return this.dayRows(on).length - this.visibleDayRows(on).length;
  }
  dayVisual(row: CommitmentRow) {
    const accountName = this.context
      .snapshot()
      ?.facts.accounts.find((item) => item.id === row.accountId)?.name;
    const image = row.invoice && accountName === 'Nubank' ? '/institutions/nubank.ico' : null;
    const series = this.context
      .snapshot()
      ?.facts.commitmentSeries?.find((item) => item.id === row.occurrence?.seriesId);
    const categoryId =
      series?.categoryId ?? (row.payment?.kind === 'expense' ? row.payment.categoryId : null);
    const category = this.catalogue.category(categoryId);
    return {
      image,
      icon: category?.icon ?? (row.invoice ? 'pi-credit-card' : 'pi-calendar'),
      color: category?.color ?? '#a9c8b5',
      label: image ? accountName : (category?.name ?? (row.invoice ? 'Fatura' : 'Compromisso')),
    };
  }
  readonly weeks = computed(() =>
    Array.from({ length: 6 }, (_, index) => this.cells().slice(index * 7, index * 7 + 7)),
  );
  readonly tabDay = computed(
    () =>
      [
        this.calendarFocus(),
        this.historyTarget()?.dueOn,
        this.day(),
        this.context.snapshot()?.asOf,
        this.cells().find((cell) => cell.enabled)?.on,
      ].find((date) => this.cells().some((cell) => cell.on === date && cell.enabled)) ?? null,
  );
  readonly only = computed(() =>
    this.historyTarget()
      ? null
      : this.preferences().view === 'list'
        ? ('commitment-agenda' as const)
        : this.preferences().view === 'calendar'
          ? ('commitment-calendar' as const)
          : null,
  );
  constructor() {
    void this.load();
    if (!this.catalogue.value()) void this.catalogue.load();
    effect((onCleanup) => {
      const grid = this.calendarGrid()?.nativeElement;
      if (!grid) return;
      const observer = new ResizeObserver(() => {
        const cellWidth = grid.clientWidth / 7;
        this.daySlots.set(Math.max(2, Math.floor((cellWidth - 10) / 20)));
      });
      observer.observe(grid);
      onCleanup(() => observer.disconnect());
    });
    effect(() => {
      const range = this.range();
      this.context.accountId();
      this.day.set(null);
      this.historyTarget.set(null);
      this.pendingId.set(null);
      this.itemIndex.set(0);
      this.calendarFocus.set(null);
      this.month.set(range ? calendarMonth(range.start).start : null);
    });
  }
  async load() {
    this.error.set(null);
    this.ready.set(false);
    try {
      const result = await window.finDesk!.storage.getCommitmentPreferences();
      if (!result.ok) {
        this.error.set(result.error.message);
        return;
      }
      this.preferences.set(parseCommitmentPreferences(result.value));
      this.ready.set(true);
    } catch {
      this.error.set('Não foi possível carregar as preferências de Compromissos.');
    }
  }
  save(change: Partial<Pick<CommitmentPreferences, 'view' | 'period'>>) {
    const next = parseCommitmentPreferences({ ...this.preferences(), ...change });
    this.preferences.set(next);
    this.layout.focused.set(null);
    const revision = ++this.revision;
    this.saveError.set(null);
    this.queue = this.queue.then(async () => {
      try {
        const result = await window.finDesk!.storage.saveCommitmentPreferences(next);
        if (!result.ok && revision === this.revision)
          this.saveError.set('Não foi possível salvar. A escolha vale apenas nesta execução.');
      } catch {
        if (revision === this.revision)
          this.saveError.set('Não foi possível salvar. A escolha vale apenas nesta execução.');
      }
    });
  }
  monthLabel() {
    const month = this.month();
    return month
      ? new Intl.DateTimeFormat('pt-BR', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${month}T12:00:00Z`))
      : '';
  }
  viewKey(event: KeyboardEvent, view: CommitmentPreferences['view']) {
    const index = this.views.findIndex((option) => option.value === view);
    const next =
      event.key === 'ArrowRight'
        ? Math.min(index + 1, this.views.length - 1)
        : event.key === 'ArrowLeft'
          ? Math.max(index - 1, 0)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? this.views.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    this.save({ view: this.views[next]!.value });
    const buttons =
      this.element.nativeElement.querySelectorAll<HTMLButtonElement>('.view-options button');
    buttons[next]?.focus({ preventScroll: true });
  }
  canMove(offset: number) {
    if (this.historyTarget()) return false;
    const month = this.month(),
      range = this.range();
    const next = month && moveCalendarMonth(month, offset);
    if (!next || !range) return false;
    const bounds = calendarMonth(next);
    return bounds.start <= range.end && bounds.end >= range.start;
  }
  move(offset: number) {
    if (this.canMove(offset)) {
      this.month.set(moveCalendarMonth(this.month()!, offset));
      this.calendarFocus.set(null);
    }
  }
  select(on: CivilDate) {
    if (this.historyTarget()) return;
    this.calendarFocus.set(on);
    this.pendingId.set(null);
    this.itemIndex.set(0);
    this.day.set(this.day() === on ? null : on);
    if (this.preferences().view === 'calendar') this.save({ view: 'split' });
  }
  selectPending(row: CommitmentRow) {
    this.day.set(null);
    this.itemIndex.set(0);
    this.pendingId.set(row.id);
    if (this.preferences().view === 'calendar') this.save({ view: 'split' });
  }
  clear() {
    this.day.set(null);
    this.pendingId.set(null);
    this.itemIndex.set(0);
  }
  clearDetail(event: Event) {
    if (this.historyTarget()) {
      event.preventDefault();
      event.stopPropagation();
      this.returnPeriod();
      return;
    }
    if (this.day() === null && this.pendingId() === null) return;
    event.preventDefault();
    event.stopPropagation();
    const day = this.day(),
      pending = this.pendingId();
    this.clear();
    afterNextRender(
      () => {
        if (this.preferences().view === 'list') {
          const views =
            this.element.nativeElement.querySelectorAll<HTMLButtonElement>('.view-options button');
          views[1]?.focus({ preventScroll: true });
          return;
        }
        Array.from(
          this.element.nativeElement.querySelectorAll<HTMLButtonElement>(
            '[data-calendar-date], [data-pending-id]',
          ),
        )
          .find((button) =>
            day !== null
              ? button.dataset['calendarDate'] === day
              : button.dataset['pendingId'] === pending,
          )
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  openHistory(dueOn: CivilDate) {
    const row = this.selected();
    const series = this.context
      .snapshot()
      ?.facts.commitmentSeries?.find((item) => item.id === row?.occurrence?.seriesId);
    if (!series || !series.priorHistory.some((item) => item.dueOn === dueOn) || !this.month())
      return;
    this.historyTarget.set({ seriesId: series.id, dueOn, returnMonth: this.month()! });
    this.month.set(calendarMonth(dueOn).start);
    this.calendarFocus.set(dueOn);
  }
  returnPeriod() {
    const target = this.historyTarget();
    if (!target) return;
    this.historyTarget.set(null);
    this.month.set(target.returnMonth);
    this.calendarFocus.set(this.day());
    afterNextRender(
      () =>
        this.element.nativeElement
          .querySelector<HTMLButtonElement>('.value-comparison button')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
  moveItem(offset: number) {
    const active = this.element.nativeElement.ownerDocument.activeElement;
    this.itemIndex.set(
      Math.max(0, Math.min(this.selectedRows().length - 1, this.selectedIndex() + offset)),
    );
    afterNextRender(
      () => {
        if (!(active instanceof HTMLButtonElement) || !active.disabled) return;
        Array.from(
          this.element.nativeElement.querySelectorAll<HTMLButtonElement>(
            '.selection-navigation button',
          ),
        )
          .find((button) => !button.disabled)
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  itemKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    this.moveItem(event.key === 'ArrowLeft' ? -1 : 1);
  }
  key(event: KeyboardEvent, on: CivilDate) {
    if (event.key === 'Escape' && this.historyTarget()) {
      event.preventDefault();
      event.stopPropagation();
      this.returnPeriod();
      return;
    }
    const weekday = (new Date(`${on}T12:00:00Z`).getUTCDay() + 6) % 7;
    const offset = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: 6 - weekday,
    }[event.key];
    if (event.key === 'Escape' && this.day()) {
      event.preventDefault();
      event.stopPropagation();
      this.day.set(null);
      return;
    }
    if (offset === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    let next: CivilDate | null = civilDate(on);
    for (let step = 0; step < Math.abs(offset) && next; step++)
      next = adjacentCivilDate(next, offset < 0 ? -1 : 1);
    if (!next || !this.range() || !containsDate(this.range()!, next)) return;
    this.calendarFocus.set(next);
    this.month.set(calendarMonth(next).start);
    const target = next;
    afterNextRender(
      () =>
        Array.from(
          this.element.nativeElement.querySelectorAll<HTMLButtonElement>('[data-calendar-date]'),
        )
          .find((node) => node.dataset['calendarDate'] === target)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
}
