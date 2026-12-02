import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { categorizedMovements } from '../../../../../application/categories';
import { formatCivilDate, formatMoney } from '../../../../../application/finance-context';
import { parseCommitmentPaymentCorrection } from '../../../../../application/commitment-payment-correction';
import type {
  CommitmentPaymentCorrectionDraft,
  CorrectCommitmentPayment,
} from '../../../../../shared/commitments';
import { FinanceContext } from '../finance-context.service';
import { CategoryStore } from '../statement/category-store.service';

@Component({
  selector: 'fd-commitment-payment-correction-form',
  imports: [FormsModule],
  templateUrl: './commitment-payment-correction-form.html',
  styleUrls: [
    './commitment-form.scss',
    './commitment-payment-form.scss',
    './commitment-payment-correction-form.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class CommitmentPaymentCorrectionForm {
  readonly draft = input.required<CommitmentPaymentCorrectionDraft>();
  readonly context = inject(FinanceContext);
  readonly catalogue = inject(CategoryStore);
  private readonly injector = inject(Injector);
  readonly closed = output<void>();
  readonly changed = output<{ id: string; mode: 'replace' | 'unlink'; replayed: boolean }>();
  readonly selectedId = signal('');
  readonly search = signal('');
  readonly shownCount = signal(8);
  readonly confirming = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private attempt: { payload: string; requestId: string } | null = null;
  readonly item = computed(() =>
    this.draft().snapshot.facts.commitments!.find((row) => row.id === this.draft().commitmentId)!,
  );
  readonly movements = computed(() =>
    categorizedMovements(
      this.draft().snapshot.facts.movements,
      this.draft().categories,
      this.draft().rules.assignments,
    ),
  );
  readonly current = computed(() =>
    this.movements().find((row) => row.id === this.draft().currentMovementId)!,
  );
  readonly currentCategory = computed(() => {
    const movement = this.current();
    return movement.kind === 'expense' && movement.categoryId
      ? this.catalogue.label(movement.categoryId)
      : 'Sem categoria';
  });
  readonly candidates = computed(() => {
    const ids = new Set(this.draft().candidateIds);
    return this.movements()
      .filter((row) => ids.has(row.id))
      .sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id));
  });
  readonly matches = computed(() => {
    const search = this.search().trim().toLocaleLowerCase('pt-BR');
    return this.candidates().filter((row) =>
      `${row.description} ${formatCivilDate(row.on)}`.toLocaleLowerCase('pt-BR').includes(search),
    );
  });
  readonly pendingStatus = computed(() =>
    this.item().dueOn < this.draft().snapshot.asOf ? 'Vencido' : 'A vencer',
  );
  readonly date = formatCivilDate;
  readonly money = formatMoney;
  constructor() {
    afterNextRender(() =>
      document
        .querySelector<HTMLElement>('fd-commitment-payment-correction-form h2')
        ?.focus({ preventScroll: true }),
    );
  }
  cancel(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.busy()) this.closed.emit();
  }
  requestRemoval() {
    this.confirming.set(true);
    this.error.set(null);
    afterNextRender(
      () =>
        document
          .querySelector<HTMLElement>(
            'fd-commitment-payment-correction-form .unlink-confirmation h3',
          )
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
  cancelRemoval() {
    this.confirming.set(false);
    this.error.set(null);
    afterNextRender(
      () =>
        document
          .querySelector<HTMLButtonElement>('fd-commitment-payment-correction-form .remove-link')
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }
  async save(mode: 'replace' | 'unlink') {
    if (this.busy() || (mode === 'unlink' && !this.confirming())) return;
    this.error.set(null);
    let input: CorrectCommitmentPayment;
    try {
      if (mode === 'replace' && !this.selectedId())
        throw new Error('Escolha outra despesa compatível.');
      const correction: CorrectCommitmentPayment['correction'] =
        mode === 'replace' ? { mode, movementId: this.selectedId() } : { mode };
      const base = {
        commitmentId: this.draft().commitmentId,
        expectedToken: this.draft().token,
        correction,
      };
      const payload = JSON.stringify(base);
      if (this.attempt?.payload !== payload)
        this.attempt = { payload, requestId: crypto.randomUUID() };
      input = parseCommitmentPaymentCorrection({ ...base, requestId: this.attempt.requestId });
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Confira a correção.');
      return;
    }
    this.busy.set(true);
    try {
      const result = await window.finDesk!.storage.correctCommitmentPayment(input);
      if (!result.ok) throw new Error(result.error.message);
      this.catalogue.value.set(result.value.categories);
      this.catalogue.rules.set(result.value.rules);
      this.catalogue.merchants.set(result.value.merchants);
      this.context.snapshot.set(result.value.snapshot);
      this.changed.emit({ id: result.value.commitmentId, mode, replayed: result.value.replayed });
    } catch (cause) {
      this.error.set(
        cause instanceof Error ? cause.message : 'Não foi possível corrigir o vínculo.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
