import {
  Component,
  ChangeDetectionStrategy,
  input,
  computed,
  signal,
  viewChild,
  ElementRef,
  inject,
  Injector,
  afterNextRender,
  afterRenderEffect,
  effect,
  untracked,
} from '@angular/core';
import {
  subscriptionPriceChart,
  subscriptionPriceGeometry,
} from '../../../../../application/subscription-price-chart';
import type { SubscriptionRow } from '../../../../../application/subscriptions';
import type { DemoSnapshot, FinancePreferences } from '../../../../../shared/storage-api';
import { DEMO_EXCHANGE_RATE } from '../../../../../fixtures/financas/demo';
import { formatCivilDate, formatMoney } from '../../../../../application/finance-context';

@Component({
  selector: 'fd-subscription-price-chart',
  templateUrl: './subscription-price-chart.html',
  styleUrl: './subscription-price-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionPriceChartComponent {
  readonly row = input.required<SubscriptionRow>();
  readonly snapshot = input.required<DemoSnapshot>();
  readonly mode = input.required<FinancePreferences['currencyMode']>();
  readonly data = computed(() =>
    subscriptionPriceChart(this.row(), this.snapshot(), this.mode(), DEMO_EXCHANGE_RATE),
  );
  readonly plot = computed(() => subscriptionPriceGeometry(this.data()));
  readonly active = signal<number | null>(null);
  readonly selected = computed(() =>
    this.active() === null ? null : (this.plot().points[this.active()!] ?? null),
  );
  readonly width = signal(300);
  readonly height = signal(210);
  private readonly surface = viewChild<ElementRef<HTMLElement>>('surface');
  private readonly tip = viewChild<ElementRef<HTMLElement>>('tip');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly money = formatMoney;
  readonly date = formatCivilDate;
  readonly signedMoney = (amount: Parameters<typeof formatMoney>[0]) =>
    `${amount.minorUnits > 0 ? '+' : ''}${formatMoney(amount)}`;
  readonly percent = (tenths: number) =>
    `${tenths > 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(tenths / 10)}%`;
  readonly shortDate = (on: string) =>
    new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).format(new Date(`${on}T12:00:00Z`));
  readonly description = computed(() => {
    const point = this.selected();
    return point
      ? `${this.date(point.on)}. ${this.money(point.amount)}. ${point.kind === 'expected' ? 'Prevista, fora das somas.' : point.source + ', cobrança registrada.'}`
      : `${this.data().count} cobranças registradas. Marcador vazado indica previsão cadastrada, fora das somas. Use as setas para consultar os pontos.`;
  });
  constructor() {
    effect(() => {
      this.data();
      untracked(() => this.clear());
    });
    effect((cleanup) => {
      if (this.active() === null) return;
      const dismiss = () => this.clear();
      const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || this.active() === null) return;
        event.preventDefault();
        event.stopPropagation();
        this.clear();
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
      const card = this.host.nativeElement.closest<HTMLElement>('fd-dashboard-card');
      const root = this.host.nativeElement.closest<HTMLElement>('.subscription-content');
      if (!surface || !card || !root) return;
      const update = () => {
        const width = Math.max(1, surface.getBoundingClientRect().width);
        // Dimensionar pela área útil, sem realimentar a altura mínima do card
        // com o crescimento do próprio gráfico durante a expansão.
        const height = Math.max(
          180,
          Math.min(320, Math.round(Math.min(width * 0.3, window.innerHeight * 0.28))),
        );
        untracked(() => {
          if (this.width() !== width || this.height() !== height) {
            this.clear();
            this.width.set(width);
            this.height.set(height);
          }
        });
      };
      const observer = new ResizeObserver(update);
      observer.observe(card);
      observer.observe(root);
      window.addEventListener('resize', update);
      update();
      cleanup(() => {
        observer.disconnect();
        window.removeEventListener('resize', update);
        this.clear();
      });
    });
  }
  clear() {
    const tip = this.tip()?.nativeElement;
    if (tip?.matches(':popover-open')) tip.hidePopover();
    this.active.set(null);
  }
  move(event: PointerEvent) {
    const rect = this.surface()!.nativeElement.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 300;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    const points = this.plot().points;
    if (!points.length) return;
    let index = 0;
    points.forEach((point, candidate) => {
      if (
        Math.abs(point.x - x) + Math.abs(point.y - y) * 0.3 <
        Math.abs(points[index]!.x - x) + Math.abs(points[index]!.y - y) * 0.3
      )
        index = candidate;
    });
    this.active.set(index);
    this.positionTip();
  }
  key(event: KeyboardEvent) {
    const count = this.plot().points.length;
    if (!count || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const current = this.active();
    const index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? count - 1
          : event.key === 'ArrowLeft'
            ? Math.max(0, (current ?? count) - 1)
            : Math.min(count - 1, (current ?? -1) + 1);
    this.active.set(index);
    this.positionTip();
  }
  private positionTip() {
    afterNextRender(
      () => {
        const tip = this.tip()?.nativeElement,
          surface = this.surface()?.nativeElement,
          point = this.selected();
        if (!tip?.isConnected || !surface || !point) return;
        const rect = surface.getBoundingClientRect();
        if (!tip.matches(':popover-open')) tip.showPopover();
        const left = rect.left + (point.x / 300) * rect.width - tip.offsetWidth / 2;
        const top = rect.top + (point.y / 100) * rect.height - tip.offsetHeight - 14;
        tip.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - tip.offsetWidth - 8, left))}px`;
        tip.style.top = `${Math.max(8, Math.min(window.innerHeight - tip.offsetHeight - 8, top))}px`;
      },
      { injector: this.injector },
    );
  }
}
