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
import { CommitmentForm } from './commitment-form';
import { CommitmentPaymentForm } from './commitment-payment-form';
import { CommitmentPaymentCorrectionForm } from './commitment-payment-correction-form';
import { CommitmentSeriesManager } from './commitment-series-manager';
import { scheduledCommitment } from '../../../../../application/commitment-series';
import { commitmentHistoryChart } from '../../../../../application/commitment-history-chart';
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
import { ALL_ACCOUNTS, formatMoney } from '../../../../../application/finance-context';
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
import type {
  CommitmentPreferences,
  CommitmentEditDraft,
  CommitmentPaymentDraft,
  CommitmentPaymentCorrectionDraft,
} from '../../../../../shared/commitments';
type CommitmentNoticeKind = 'saved' | 'paid' | 'corrected' | 'unlinked' | 'replayed';
@Component({
  selector: 'fd-commitment-page',
  imports: [
    CardBoard,
    CardLayoutAction,
    CommitmentDetail,
    CommitmentForm,
    CommitmentPaymentForm,
    CommitmentPaymentCorrectionForm,
    CommitmentSeriesManager,
  ],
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
  private readonly board = viewChild(CardBoard);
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
  readonly showForm = signal(false);
  readonly managerId = signal<string | null | undefined>(undefined);
  private seriesFocusReturn = '.manage-series-list';
  readonly editDraft = signal<CommitmentEditDraft | null>(null);
  readonly paymentDraft = signal<CommitmentPaymentDraft | null>(null);
  readonly correctionDraft = signal<CommitmentPaymentCorrectionDraft | null>(null);
  readonly loadingLabel = signal('Abrindo edição…');
  readonly editLoading = signal(false);
  readonly editError = signal<string | null>(null);
  private editReturn: {
    key: string;
    day: CivilDate | null;
    pendingId: string | null;
    itemIndex: number;
    month: CivilDate | null;
    reveal: { id: string; dueOn: CivilDate; returnMonth: CivilDate } | null;
  } | null = null;
  readonly saveNotice = signal<{ id: string; outside: boolean; kind: CommitmentNoticeKind } | null>(
    null,
  );
  readonly revealTarget = signal<{ id: string; dueOn: CivilDate; returnMonth: CivilDate } | null>(
    null,
  );
  private lastContextKey = '';
  readonly date = formatCivilDate;
  readonly filters = [
    { value: 'all' as const, label: 'Todos' },
    { value: 'upcoming' as const, label: 'A vencer' },
    { value: 'overdue' as const, label: 'Vencidos' },
    { value: 'paid' as const, label: 'Pagos' },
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
      name: series.destination ?? series.schedule?.name ?? 'Compromisso',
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
  readonly revealedRow = computed<CommitmentRow | null>(() => {
    const target = this.revealTarget(),
      snapshot = this.context.snapshot();
    if (!target || !snapshot) return null;
    return (
      commitments(
        snapshot,
        ALL_ACCOUNTS,
        { start: target.dueOn, end: target.dueOn },
        'all',
        target.dueOn,
      )?.rows.find((row) => row.id === `bill:${target.id}`) ?? null
    );
  });
  readonly cells = computed(() =>
    this.month() && this.range()
      ? commitmentCalendar(
          this.month()!,
          this.revealTarget()
            ? { start: this.revealTarget()!.dueOn, end: this.revealTarget()!.dueOn }
            : this.historyTarget()
              ? { start: this.historyTarget()!.dueOn, end: this.historyTarget()!.dueOn }
              : this.range()!,
          this.revealTarget()
            ? this.revealedRow()
              ? [this.revealedRow()!]
              : []
            : this.historyTarget()
              ? this.historyRow()
                ? [this.historyRow()!]
                : []
              : (this.query()?.periodRows ?? []),
        )
      : [],
  );
  readonly selectedRows = computed(() =>
    this.revealTarget() !== null
      ? this.revealedRow()
        ? [this.revealedRow()!]
        : []
      : this.historyTarget() !== null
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
  readonly compactDetail = computed(() => {
    if (
      this.managerId() !== undefined ||
      this.showForm() ||
      this.paymentDraft() ||
      this.correctionDraft()
    )
      return false;
    const row = this.selected(),
      snapshot = this.context.snapshot();
    if (!row || !snapshot) return false;
    const seriesId = this.historyTarget()?.seriesId ?? row.occurrence?.seriesId;
    return (
      !seriesId ||
      commitmentHistoryChart(snapshot, seriesId, this.context.currencyMode(), DEMO_EXCHANGE_RATE)
        .status !== 'ready'
    );
  });
  readonly hasForecasts = computed(
    () => this.query()?.periodRows.some((row) => row.planned) ?? false,
  );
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
    return `${commitmentStatus(row, this.context.snapshot()!.asOf)}${row.planned ? ' · Previsto' : ''}`;
  }
  dayRows(on: CivilDate): readonly CommitmentRow[] {
    if (this.revealTarget()) return this.revealedRow()?.dueOn === on ? [this.revealedRow()!] : [];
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
      row.occurrence?.categoryId !== undefined
        ? row.occurrence.categoryId
        : (series?.categoryId ?? (row.payment?.kind === 'expense' ? row.payment.categoryId : null));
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
        this.revealTarget()?.dueOn,
        this.historyTarget()?.dueOn,
        this.day(),
        this.context.snapshot()?.asOf,
        this.cells().find((cell) => cell.enabled)?.on,
      ].find((date) => this.cells().some((cell) => cell.on === date && cell.enabled)) ?? null,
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
      const key = `${this.context.accountId()}|${range?.start ?? ''}|${range?.end ?? ''}`;
      if (key === this.lastContextKey) return;
      this.lastContextKey = key;
      this.managerId.set(undefined);
      this.day.set(null);
      this.historyTarget.set(null);
      this.revealTarget.set(null);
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
      this.preferences.set({ ...parseCommitmentPreferences(result.value), view: 'split' });
      this.ready.set(true);
    } catch {
      this.error.set('Não foi possível carregar as preferências de Compromissos.');
    }
  }
  save(change: Partial<Pick<CommitmentPreferences, 'period'>>) {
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
  toggleFocus(id: 'commitment-calendar' | 'commitment-agenda') {
    this.board()?.toggleFocus(id);
  }
  private revealDetails() {
    if (this.layout.focused() === 'commitment-calendar') this.toggleFocus('commitment-calendar');
  }
  canMove(offset: number) {
    if (this.historyTarget() || this.revealTarget()) return false;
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
    if (this.historyTarget() || this.revealTarget()) return;
    this.calendarFocus.set(on);
    this.pendingId.set(null);
    this.itemIndex.set(0);
    this.day.set(this.day() === on ? null : on);
    this.revealDetails();
  }
  selectPending(row: CommitmentRow) {
    this.day.set(null);
    this.itemIndex.set(0);
    this.pendingId.set(row.id);
    this.revealDetails();
  }
  clear() {
    this.day.set(null);
    this.pendingId.set(null);
    this.itemIndex.set(0);
  }
  clearDetail(event: Event) {
    if (this.layout.focused()) return;
    if (this.historyTarget() || this.revealTarget()) {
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
    if (series?.schedule) {
      const previous = this.context
        .snapshot()
        ?.facts.commitments?.find(
          (item) =>
            item.seriesId === series.id && item.dueOn === dueOn && item.paymentMovementId !== null,
        );
      if (previous) this.openSaved(previous.id);
      return;
    }
    if (!series || !series.priorHistory.some((item) => item.dueOn === dueOn) || !this.month())
      return;
    this.historyTarget.set({ seriesId: series.id, dueOn, returnMonth: this.month()! });
    this.month.set(calendarMonth(dueOn).start);
    this.calendarFocus.set(dueOn);
  }
  returnPeriod() {
    const revealed = this.revealTarget();
    if (revealed) {
      this.revealTarget.set(null);
      this.month.set(revealed.returnMonth);
      this.calendarFocus.set(this.day());
      return;
    }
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
  add() {
    this.revealDetails();
    this.editDraft.set(null);
    this.editError.set(null);
    this.editReturn = null;
    this.showForm.set(true);
    this.saveNotice.set(null);
  }
  manageSeries(id: string | null = null) {
    if (this.showForm() || this.paymentDraft() || this.correctionDraft() || this.editLoading())
      return;
    this.revealDetails();
    this.seriesFocusReturn = id ? 'fd-commitment-detail .manage-series' : '.manage-series-list';
    this.managerId.set(id);
  }
  closeManager() {
    this.managerId.set(undefined);
    afterNextRender(
      () =>
        this.element.nativeElement
          .querySelector<HTMLElement>(this.seriesFocusReturn)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
  async edit(id: string) {
    if (this.editLoading() || this.showForm() || this.paymentDraft() || this.correctionDraft())
      return;
    this.loadingLabel.set('Abrindo edição…');
    this.editLoading.set(true);
    this.editError.set(null);
    const key = this.lastContextKey;
    try {
      const result = await window.finDesk!.storage.getCommitmentEdit(id);
      if (!result.ok) throw new Error(result.error.message);
      if (key !== this.lastContextKey || this.selected()?.occurrence?.id !== id) return;
      this.editReturn = {
        key,
        day: this.day(),
        pendingId: this.pendingId(),
        itemIndex: this.itemIndex(),
        month: this.month(),
        reveal: this.revealTarget(),
      };
      this.context.snapshot.set(result.value.snapshot);
      this.editDraft.set(result.value);
      this.showForm.set(true);
      this.saveNotice.set(null);
    } catch (cause) {
      this.editError.set(
        cause instanceof Error ? cause.message : 'Não foi possível abrir a edição.',
      );
    } finally {
      this.editLoading.set(false);
    }
  }
  async pay(id: string) {
    if (this.editLoading() || this.showForm() || this.paymentDraft() || this.correctionDraft())
      return;
    this.loadingLabel.set('Abrindo pagamento…');
    this.editLoading.set(true);
    this.editError.set(null);
    const key = this.lastContextKey;
    try {
      const result = await window.finDesk!.storage.getCommitmentPayment(id);
      if (!result.ok) throw new Error(result.error.message);
      if (key !== this.lastContextKey || this.selected()?.occurrence?.id !== id) return;
      this.editReturn = {
        key,
        day: this.day(),
        pendingId: this.pendingId(),
        itemIndex: this.itemIndex(),
        month: this.month(),
        reveal: this.revealTarget(),
      };
      this.context.snapshot.set(result.value.snapshot);
      this.catalogue.value.set(result.value.categories);
      this.catalogue.rules.set(result.value.rules);
      this.catalogue.merchants.set(result.value.merchants);
      this.paymentDraft.set(result.value);
      this.saveNotice.set(null);
    } catch (cause) {
      this.editError.set(
        cause instanceof Error ? cause.message : 'Não foi possível abrir o registro de pagamento.',
      );
    } finally {
      this.editLoading.set(false);
    }
  }
  async correct(id: string) {
    if (this.editLoading() || this.showForm() || this.paymentDraft() || this.correctionDraft())
      return;
    this.loadingLabel.set('Carregando vínculo…');
    this.editLoading.set(true);
    this.editError.set(null);
    const key = this.lastContextKey;
    try {
      const result = await window.finDesk!.storage.getCommitmentPaymentCorrection(id);
      if (!result.ok) {
        const latest = await window.finDesk!.storage.getDemo();
        if (latest.ok) this.context.snapshot.set(latest.value);
        throw new Error(result.error.message);
      }
      if (key !== this.lastContextKey || this.selected()?.occurrence?.id !== id) return;
      this.editReturn = {
        key,
        day: this.day(),
        pendingId: this.pendingId(),
        itemIndex: this.itemIndex(),
        month: this.month(),
        reveal: this.revealTarget(),
      };
      this.context.snapshot.set(result.value.snapshot);
      this.catalogue.value.set(result.value.categories);
      this.catalogue.rules.set(result.value.rules);
      this.catalogue.merchants.set(result.value.merchants);
      this.correctionDraft.set(result.value);
      this.saveNotice.set(null);
    } catch (cause) {
      this.editError.set(
        cause instanceof Error ? cause.message : 'Não foi possível carregar o vínculo.',
      );
    } finally {
      this.editLoading.set(false);
    }
  }
  corrected(event: { id: string; mode: 'replace' | 'unlink'; replayed: boolean }) {
    this.correctionDraft.set(null);
    if (this.revealTarget()) this.returnPeriod();
    this.created(
      event.id,
      event.replayed ? 'replayed' : event.mode === 'unlink' ? 'unlinked' : 'corrected',
    );
  }
  paid(event: { id: string; replayed: boolean }) {
    this.paymentDraft.set(null);
    if (this.revealTarget()) this.returnPeriod();
    this.created(event.id, event.replayed ? 'replayed' : 'paid');
  }
  noticeText(notice: { outside: boolean; kind: CommitmentNoticeKind }) {
    const texts = {
      saved: 'Compromisso salvo.',
      paid: 'Pagamento registrado.',
      corrected: 'Vínculo corrigido.',
      unlinked: 'Vínculo removido. A despesa foi preservada.',
      replayed: 'Solicitação já processada. Confira o estado atual do compromisso.',
    };
    if (!notice.outside) return texts[notice.kind];
    return notice.kind === 'saved'
      ? 'Compromisso salvo fora da consulta atual.'
      : `${texts[notice.kind]} Compromisso fora da consulta atual.`;
  }
  created(id: string, kind: CommitmentNoticeKind = 'saved') {
    this.showForm.set(false);
    const editing = this.editDraft() !== null;
    this.editDraft.set(null);
    this.editReturn = null;
    if (editing && this.revealTarget()) this.returnPeriod();
    const row =
      this.context.snapshot()!.facts.commitments!.find((item) => item.id === id) ??
      scheduledCommitment(this.context.snapshot()!, id);
    if (!row) return;
    const matching = this.query()?.periodRows.find((item) => item.id === `bill:${id}`);
    afterNextRender(
      () => {
        this.element.nativeElement
          .querySelector<HTMLElement>(matching ? '.detail-panel' : '.save-notice button')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
    if (!matching) {
      this.saveNotice.set({ id, outside: true, kind });
      return;
    }
    this.saveNotice.set({ id, outside: false, kind });
    this.pendingId.set(null);
    this.month.set(calendarMonth(row.dueOn).start);
    this.day.set(row.dueOn);
    this.itemIndex.set(this.query()?.rows.findIndex((item) => item.id === `bill:${id}`) ?? 0);
    this.revealDetails();
  }
  closeForm() {
    const editing = this.editDraft() !== null;
    const paying = this.paymentDraft() !== null;
    const correcting = this.correctionDraft() !== null;
    this.correctionDraft.set(null);
    this.paymentDraft.set(null);
    this.showForm.set(false);
    this.editDraft.set(null);
    const previous = this.editReturn;
    this.editReturn = null;
    if (previous?.key === this.lastContextKey) {
      this.day.set(previous.day);
      this.pendingId.set(previous.pendingId);
      this.itemIndex.set(previous.itemIndex);
      this.month.set(previous.month);
      this.revealTarget.set(previous.reveal);
    }
    afterNextRender(
      () => {
        const target =
          this.element.nativeElement.querySelector<HTMLElement>(
            correcting
              ? '.correct-payment'
              : paying
                ? '.register-payment'
                : editing
                  ? '.edit-commitment'
                  : '.add-commitment',
          ) ?? this.element.nativeElement.querySelector<HTMLElement>('.detail-panel');
        target?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  openSaved(id: string) {
    const snapshot = this.context.snapshot();
    const row =
      snapshot?.facts.commitments?.find((item) => item.id === id) ??
      (snapshot ? scheduledCommitment(snapshot, id) : null);
    if (!row || !this.month()) return;
    this.revealTarget.set({
      id,
      dueOn: row.dueOn,
      returnMonth: this.revealTarget()?.returnMonth ?? this.month()!,
    });
    this.month.set(calendarMonth(row.dueOn).start);
    this.calendarFocus.set(row.dueOn);
    this.saveNotice.set(null);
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
    if (event.key === 'Escape' && (this.historyTarget() || this.revealTarget())) {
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
