import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  commitmentHistoryChart,
  historyChartGeometry,
  type CommitmentChartMode,
} from '../../../../../application/commitment-history-chart';
import { formatCivilDate, formatMoney } from '../../../../../application/finance-context';
import { DEMO_EXCHANGE_RATE } from '../../../../../fixtures/financas/demo';
import type { DemoSnapshot, FinancePreferences } from '../../../../../shared/storage-api';
import type { CivilDate } from '../../../../../domain/civil-date';
import type { Money } from '../../../../../domain/money';
import { CARD_GRID } from '../../../../../application/card-layout';
import { CardLayoutState } from '../cards/card-layout.service';

@Component({
  selector: 'fd-commitment-history-chart',
  templateUrl: './commitment-history-chart.html',
  styleUrl: './commitment-history-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommitmentHistoryChartComponent {
  readonly snapshot = input.required<DemoSnapshot>();
  readonly seriesId = input.required<string>();
  readonly currency = input.required<FinancePreferences['currencyMode']>();
  readonly mode = signal<CommitmentChartMode>('cumulative');
  readonly data = computed(() =>
    commitmentHistoryChart(this.snapshot(), this.seriesId(), this.currency(), DEMO_EXCHANGE_RATE),
  );
  readonly plot = computed(() => historyChartGeometry(this.data(), this.mode()));
  readonly active = signal<{
    day: number;
    payment: number | null;
    x: number;
    y: number;
  } | null>(null);
  readonly selected = computed(() =>
    this.active() ? (this.data().days[this.active()!.day] ?? null) : null,
  );
  readonly gap = computed(() =>
    this.active()
      ? (this.plot().gaps.find(
          (band) => this.active()!.x >= band.x && this.active()!.x <= band.x + band.width,
        )?.range ?? null)
      : null,
  );
  readonly summary = computed(() => {
    if (this.mode() === 'cumulative') return this.data().total;
    const day = this.selected() ?? this.data().days.at(-1);
    return day?.payments[this.active()?.payment ?? day.payments.length - 1]?.amount ?? null;
  });
  readonly tooltipPayments = computed(() => {
    const day = this.selected();
    if (!day) return [];
    const selected = this.active()?.payment;
    return selected === null || selected === undefined
      ? day.payments.slice(0, 2)
      : [day.payments[selected]!, ...day.payments.filter((_, index) => index !== selected)].slice(
          0,
          2,
        );
  });
  readonly height = signal(200);
  readonly width = signal(300);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly layout = inject(CardLayoutState);
  private readonly surface = viewChild<ElementRef<HTMLElement>>('surface');
  private readonly tip = viewChild<ElementRef<HTMLElement>>('tip');
  readonly date = formatCivilDate;
  readonly money = formatMoney;
  readonly axisMoney = (amount: Money) =>
    amount.minorUnits >= 100000000
      ? new Intl.NumberFormat('pt-BR', {
          style: 'currency',
          currency: amount.currency,
          notation: 'compact',
          maximumFractionDigits: 1,
        }).format(amount.minorUnits / 100)
      : formatMoney(amount);
  readonly month = (on: CivilDate) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(
      new Date(`${on}T12:00:00Z`),
    );
  readonly description = computed(() => {
    const data = this.data(),
      selected = this.selected();
    return selected
      ? `${this.date(selected.on)}. ${selected.payments.map((item) => `${this.money(item.amount)}, vencimento ${this.date(item.dueOn)}`).join('; ')}. Acumulado registrado ${this.money(selected.cumulative)}.`
      : `${data.count} pagamentos registrados${data.total ? ', acumulado ' + this.money(data.total) : ''}. Use as setas para consultar os registros.`;
  });
  constructor() {
    effect(() => {
      this.data();
      this.active.set(null);
    });
    effect((cleanup) => {
      if (!this.active()) return;
      const dismiss = () => this.clear();
      const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        this.clear();
        event.preventDefault();
        event.stopPropagation();
      };
      window.addEventListener('scroll', dismiss, true);
      window.addEventListener('resize', dismiss);
      window.addEventListener('keydown', escape, true);
      cleanup(() => {
        window.removeEventListener('scroll', dismiss, true);
        window.removeEventListener('resize', dismiss);
        window.removeEventListener('keydown', escape, true);
      });
    });
    afterRenderEffect((cleanup) => {
      const surface = this.surface()?.nativeElement;
      const root = this.element.nativeElement.closest<HTMLElement>('.agenda-content');
      const card = this.element.nativeElement.closest<HTMLElement>('[data-card-id]');
      if (!surface || !root || !card) return;
      const placement = this.layout.layout().cards.find((item) => item.id === 'commitment-agenda');
      // A altura mínima do conteúdo inclui o gráfico. Usar a preferência fora do
      // foco evita que a expansão temporária se transforme num mínimo permanente.
      const preferred =
        this.layout.focused() === 'commitment-agenda' || !placement
          ? null
          : placement.rows * (CARD_GRID.rowHeight + CARD_GRID.gap) - CARD_GRID.gap;
      const update = () => {
        const extra =
          root.getBoundingClientRect().height - surface.getBoundingClientRect().height + 2;
        const next = Math.max(
          180,
          Math.min(360, Math.round((preferred ?? card.getBoundingClientRect().height) - extra)),
        );
        untracked(() => {
          if (this.height() !== next) this.height.set(next);
          const width = Math.max(1, surface.getBoundingClientRect().width);
          if (this.width() !== width) this.width.set(width);
        });
      };
      const observer = new ResizeObserver(update);
      observer.observe(root);
      observer.observe(card);
      update();
      cleanup(() => observer.disconnect());
    });
  }
  choose(mode: CommitmentChartMode) {
    this.mode.set(mode);
    this.active.set(null);
  }
  clear() {
    const tip = this.tip()?.nativeElement;
    if (tip?.matches(':popover-open')) tip.hidePopover();
    this.active.set(null);
  }
  move(event: PointerEvent) {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (!rect.width || !rect.height || !this.plot().points.length) return;
    const x = Math.max(4, Math.min(296, ((event.clientX - rect.left) / rect.width) * 300));
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    const points = this.plot().points;
    if (this.mode() === 'cumulative') {
      const point =
        [...points].reverse().find((p) => p.x <= x || Math.abs(p.x - x) < 3) ?? points[0]!;
      this.active.set({
        ...point,
        x: points.length === 1 || Math.abs(point.x - x) < 3 ? point.x : x,
      });
    } else {
      const point = points.reduce((best, p) =>
        Math.abs(p.x - x) + Math.abs(p.y - y) * 0.3 <
        Math.abs(best.x - x) + Math.abs(best.y - y) * 0.3
          ? p
          : best,
      );
      this.active.set(point);
    }
    this.positionTip();
  }
  key(event: KeyboardEvent) {
    const points = this.plot().points;
    if (!points.length) return;
    const current = this.active();
    const selected = current
      ? points.findIndex((point) => point.day === current.day && point.payment === current.payment)
      : -1;
    let index: number;
    switch (event.key) {
      case 'ArrowLeft':
        index = Math.max(0, (selected < 0 ? points.length : selected) - 1);
        break;
      case 'ArrowRight':
        index = Math.min(points.length - 1, selected + 1);
        break;
      case 'Home':
        index = 0;
        break;
      case 'End':
        index = points.length - 1;
        break;
      case 'Escape':
        if (this.active()) {
          this.clear();
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    const point = points[index]!;
    this.active.set(point);
    this.positionTip();
  }
  private positionTip() {
    afterNextRender(
      () => {
        const tip = this.tip()?.nativeElement,
          active = this.active(),
          surface = this.surface()?.nativeElement;
        if (!tip?.isConnected || !active || !surface) return;
        const rect = surface.getBoundingClientRect();
        const anchorX = rect.left + (active.x / 300) * rect.width;
        const anchorY = rect.top + (active.y / 100) * rect.height;
        // A camada nativa escapa de overflow/transform dos cards. Posicionar
        // antes da pintura evita expor a dica na origem durante a abertura.
        if (!tip.matches(':popover-open')) tip.showPopover();
        tip.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - tip.offsetWidth - 8, anchorX - tip.offsetWidth / 2))}px`;
        tip.style.top = `${Math.max(8, Math.min(window.innerHeight - tip.offsetHeight - 8, anchorY - tip.offsetHeight - 14))}px`;
      },
      { injector: this.injector },
    );
  }
}
