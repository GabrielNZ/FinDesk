import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ALL_ACCOUNTS,
  formatCivilDate,
  formatMoney,
} from '../../../../../application/finance-context';
import {
  parseSeriesChange,
  planSeriesChange,
} from '../../../../../application/commitment-series-management';
import { parseExpenseAmount } from '../../../../../application/expenses';
import {
  MANUAL_SERIES_SOURCE,
  nextScheduledOn,
  scheduledOccurrence,
  pauseAt,
} from '../../../../../domain/commitment-schedule';
import { civilDate } from '../../../../../domain/civil-date';
import type { CommitmentSeries } from '../../../../../domain/finance-facts';
import type {
  ChangeCommitmentSeries,
  CommitmentSeriesDraft,
} from '../../../../../shared/commitments';
import { FinanceContext } from '../finance-context.service';
import { CategoryStore } from '../statement/category-store.service';

@Component({
  selector: 'fd-commitment-series-manager',
  imports: [FormsModule],
  templateUrl: './commitment-series-manager.html',
  styleUrls: ['./commitment-form.scss', './commitment-series-manager.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class CommitmentSeriesManager {
  readonly initialId = input<string | null>(null);
  readonly focused = input(false);
  readonly focusRequested = output<void>();
  readonly closed = output<void>();
  readonly context = inject(FinanceContext);
  readonly catalogue = inject(CategoryStore);
  private readonly injector = inject(Injector);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly selectedId = signal<string | null>(null);
  readonly mode = signal<'view' | 'edit' | 'end' | 'pause' | 'resume'>('view');
  readonly busy = signal(false);
  readonly confirming = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly draft = signal<CommitmentSeriesDraft | null>(null);
  readonly from = signal('');
  readonly name = signal('');
  readonly amount = signal('');
  readonly destination = signal('');
  readonly categoryId = signal<string | null>(null);
  readonly until = signal(this.context.snapshot()!.asOf as string);
  private attempt: { input: string; requestId: string } | null = null;
  readonly date = formatCivilDate;
  readonly civilDateUntil = () => civilDate(this.until());
  readonly civilDateFrom = () => civilDate(this.from());
  private readonly previewId = crypto.randomUUID();
  readonly money = formatMoney;
  readonly series = computed(
    () =>
      this.context
        .snapshot()
        ?.facts.commitmentSeries?.find((item) => item.id === this.selectedId()) ?? null,
  );
  readonly entries = computed(() =>
    (this.context.snapshot()?.facts.commitmentSeries ?? []).filter(
      (item) =>
        !!item.schedule &&
        item.origin.sourceId === MANUAL_SERIES_SOURCE &&
        (this.context.accountId() === ALL_ACCOUNTS || item.accountId === this.context.accountId()),
    ),
  );
  readonly nextOn = computed(() =>
    this.series() ? nextScheduledOn(this.series()!, this.context.snapshot()!.asOf) : null,
  );
  readonly fields = computed(() => {
    const series = this.series();
    if (!series?.schedule) return null;
    const next = this.nextOn();
    return next ? scheduledOccurrence(series, next) : this.latest(series);
  });
  readonly cutoff = computed(
    () => this.series()?.management?.endedOn ?? this.series()?.schedule?.until ?? null,
  );
  readonly openPause = computed(() => {
    const last = this.series()?.management?.pauses?.at(-1);
    return last?.until === null ? last : null;
  });
  readonly pauseMin = computed(() => {
    const today = this.context.snapshot()!.asOf;
    const bound =
      this.mode() === 'resume'
        ? this.openPause()?.from
        : this.series()?.management?.pauses?.at(-1)?.until;
    return bound && bound > today ? bound : today;
  });
  readonly canPause = computed(() => {
    const series = this.series(),
      last = series?.management?.pauses?.at(-1),
      today = this.context.snapshot()!.asOf;
    const from = last?.until && last.until > today ? last.until : today;
    return (
      !!series &&
      !series.management?.endedOn &&
      !this.openPause() &&
      !!nextScheduledOn(series, from)
    );
  });
  readonly canResume = computed(
    () =>
      !!this.openPause() &&
      !this.series()?.management?.endedOn &&
      (!this.cutoff() || this.cutoff()! >= this.context.snapshot()!.asOf),
  );
  readonly pausePreview = computed(() => {
    const draft = this.draft(),
      mode = this.mode();
    if (!draft || (mode !== 'pause' && mode !== 'resume')) return null;
    try {
      const categories = this.catalogue.value();
      if (!categories) throw new Error('Aguarde o carregamento das categorias.');
      const next = planSeriesChange(draft.snapshot, categories, {
        seriesId: draft.seriesId,
        expectedToken: draft.token,
        requestId: this.previewId,
        change: { mode, from: civilDate(this.from()) },
      });
      const series = next.facts.commitmentSeries!.find((item) => item.id === draft.seriesId)!;
      return { next: nextScheduledOn(series, civilDate(this.from())), error: null };
    } catch (cause) {
      return { next: null, error: cause instanceof Error ? cause.message : 'Confira a data.' };
    }
  });
  constructor() {
    effect(() => {
      this.selectedId.set(this.initialId());
      this.mode.set('view');
      this.draft.set(null);
      this.error.set(null);
    });
    afterNextRender(() => this.focus('h2'));
  }
  latest(series: CommitmentSeries) {
    return (
      series.management?.revisions.at(-1) ?? {
        name: series.schedule!.name,
        amount: series.schedule!.amount,
        destination: series.destination,
        categoryId: series.categoryId,
      }
    );
  }
  accountName(series: CommitmentSeries) {
    return (
      this.context.snapshot()!.facts.accounts.find((item) => item.id === series.accountId)?.name ??
      'Conta indisponível'
    );
  }
  pauseLabel(series: CommitmentSeries): string | null {
    const pauses = series.management?.pauses,
      today = this.context.snapshot()!.asOf;
    if (!pauses?.length) return null;
    const active = pauseAt(series, today),
      future = pauses.find((pause) => pause.from > today && pause.until !== pause.from),
      last = pauses.at(-1)!;
    if (active)
      return `Pausada desde ${this.date(active.from)}${active.until ? ' · retomada em ' + this.date(active.until) : ''}`;
    if (future)
      return `Pausa programada: ${this.date(future.from)}${future.until ? ' · retomada em ' + this.date(future.until) : ''}`;
    return last.until === last.from
      ? `Pausa desfeita em ${this.date(last.from)}`
      : last.until
        ? `Retomada desde ${this.date(last.until)}`
        : null;
  }
  open(id: string | null) {
    if (this.busy()) return;
    this.selectedId.set(id);
    this.mode.set('view');
    this.error.set(null);
    this.notice.set(null);
    this.draft.set(null);
    this.focus('h2');
  }
  private focus(selector: string) {
    afterNextRender(
      () =>
        this.element.nativeElement
          .querySelector<HTMLElement>(selector)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
  async begin(mode: 'edit' | 'end' | 'pause' | 'resume') {
    if (!this.selectedId() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const response = await window.finDesk!.storage.getCommitmentSeries(this.selectedId()!);
      if (!response.ok) throw new Error(response.error.message);
      this.context.snapshot.set(response.value.snapshot);
      this.draft.set(response.value);
      const series = this.series()!,
        on = this.nextOn(),
        fields = this.fields()!;
      if ((mode === 'pause' && !this.canPause()) || (mode === 'resume' && !this.canResume()))
        throw new Error('Esta ação não está disponível para a recorrência atual.');
      if (mode === 'edit' && !on) throw new Error('Não há novo vencimento vigente para alterar.');
      if (
        mode === 'end' &&
        series.management?.endedOn !== undefined &&
        series.management.endedOn !== null
      )
        throw new Error('O encerramento já foi registrado.');
      this.from.set(on ?? '');
      this.name.set(fields.name);
      this.amount.set(
        `${Math.floor(fields.amount!.minorUnits / 100)},${String(fields.amount!.minorUnits % 100).padStart(2, '0')}`,
      );
      this.destination.set(fields.destination ?? '');
      this.categoryId.set(fields.categoryId ?? null);
      this.until.set(response.value.snapshot.asOf);
      this.confirming.set(false);
      this.attempt = null;
      this.mode.set(mode);
      if (mode === 'pause' || mode === 'resume') this.from.set(this.pauseMin());
      this.focus(
        mode === 'edit'
          ? '[name="seriesFrom"]'
          : mode === 'end'
            ? '[name="seriesUntil"]'
            : '[name="seriesPauseOn"]',
      );
    } catch (cause) {
      this.error.set(
        cause instanceof Error ? cause.message : 'Não foi possível abrir a recorrência.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  requestEnd() {
    try {
      const until = civilDate(this.until());
      if (
        until < this.context.snapshot()!.asOf ||
        (this.series()!.schedule!.until && until > this.series()!.schedule!.until!)
      )
        throw new Error('Confira a data de término.');
      this.error.set(null);
      this.confirming.set(true);
      this.focus('.end-confirmation h3');
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Confira o término.');
    }
  }
  requestPause() {
    const preview = this.pausePreview();
    if (!preview || preview.error) {
      this.error.set(preview?.error ?? 'Confira a data.');
      return;
    }
    this.error.set(null);
    this.confirming.set(true);
    this.focus('.pause-confirmation h3');
  }
  async save() {
    if (this.busy() || !this.draft() || (this.mode() !== 'edit' && !this.confirming())) return;
    let input: ChangeCommitmentSeries;
    try {
      const change: ChangeCommitmentSeries['change'] =
        this.mode() === 'end'
          ? { mode: 'end', until: civilDate(this.until()) }
          : this.mode() === 'pause' || this.mode() === 'resume'
            ? { mode: this.mode() as 'pause' | 'resume', from: civilDate(this.from()) }
            : {
                mode: 'edit',
                from: civilDate(this.from()),
                name: this.name().trim(),
                amountMinor: parseExpenseAmount(this.amount()),
                destination: this.destination().trim() || null,
                categoryId: this.categoryId(),
              };
      const serialized = JSON.stringify(change);
      if (this.attempt?.input !== serialized)
        this.attempt = { input: serialized, requestId: crypto.randomUUID() };
      input = parseSeriesChange({
        requestId: this.attempt.requestId,
        seriesId: this.selectedId()!,
        expectedToken: this.draft()!.token,
        change,
      });
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Confira os campos.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const response = await window.finDesk!.storage.changeCommitmentSeries(input);
      if (!response.ok) throw new Error(response.error.message);
      this.context.snapshot.set(response.value.snapshot);
      this.draft.set(null);
      this.confirming.set(false);
      this.mode.set('view');
      this.notice.set(
        response.value.replayed
          ? 'Solicitação já processada. Confira a configuração atual.'
          : input.change.mode === 'end'
            ? 'Encerramento registrado. Os compromissos registrados foram preservados.'
            : input.change.mode === 'pause'
              ? 'Pausa registrada. Compromissos e pagamentos foram preservados.'
              : input.change.mode === 'resume'
                ? 'Retomada registrada. Meses pausados não foram acumulados.'
                : 'Alteração salva. Pagamentos e vencimentos anteriores foram preservados.',
      );
      this.focus('h2');
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Não foi possível salvar.');
    } finally {
      this.busy.set(false);
    }
  }
  cancel(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.busy()) return;
    if (this.confirming()) {
      this.confirming.set(false);
      this.focus(this.mode() === 'end' ? '[name="seriesUntil"]' : '[name="seriesPauseOn"]');
      return;
    }
    if (this.mode() !== 'view') {
      this.mode.set('view');
      this.error.set(null);
      this.draft.set(null);
      this.focus('h2');
      return;
    }
    this.closed.emit();
  }
}
