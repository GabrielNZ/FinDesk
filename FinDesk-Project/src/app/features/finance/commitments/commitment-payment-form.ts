import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { adjacentCivilDate, civilDate } from '../../../../../domain/civil-date';
import { formatCivilDate, formatMoney } from '../../../../../application/finance-context';
import { categorizedMovements } from '../../../../../application/categories';
import { parseCommitmentPayment } from '../../../../../application/commitment-payment';
import type {
  CommitmentPaymentDraft,
  RegisterCommitmentPayment,
} from '../../../../../shared/commitments';
import { FinanceContext } from '../finance-context.service';
import { CategoryStore } from '../statement/category-store.service';

@Component({
  selector: 'fd-commitment-payment-form',
  imports: [FormsModule],
  templateUrl: './commitment-payment-form.html',
  styleUrls: ['./commitment-form.scss', './commitment-payment-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class CommitmentPaymentForm {
  readonly draft = input.required<CommitmentPaymentDraft>();
  readonly context = inject(FinanceContext);
  readonly catalogue = inject(CategoryStore);
  readonly closed = output<void>();
  readonly paid = output<{ id: string; replayed: boolean }>();
  readonly mode = signal<'existing' | 'new'>('existing');
  readonly selectedId = signal('');
  readonly on = signal(this.context.snapshot()!.asOf as string);
  readonly categoryId = signal<string | null | undefined>(undefined);
  readonly search = signal('');
  readonly shownCount = signal(8);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private attempt: { payload: string; requestId: string } | null = null;
  readonly item = computed(() =>
    this.draft().snapshot.facts.commitments!.find((row) => row.id === this.draft().commitmentId)!,
  );
  readonly account = computed(() =>
    this.draft().snapshot.facts.accounts.find((row) => row.id === this.item().accountId)!,
  );
  readonly minDate = computed(() => adjacentCivilDate(this.account().openingOn, 1));
  readonly chosenCategory = computed(() =>
    this.categoryId() === undefined ? (this.item().categoryId ?? null) : this.categoryId()!,
  );
  readonly candidates = computed(() => {
    const draft = this.draft(),
      ids = new Set(draft.candidateIds);
    return [
      ...categorizedMovements(
        draft.snapshot.facts.movements.filter((row) => ids.has(row.id)),
        draft.categories,
        draft.rules.assignments,
      ),
    ].sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id));
  });
  readonly matches = computed(() => {
    const search = this.search().trim().toLocaleLowerCase('pt-BR');
    return this.candidates().filter((row) =>
      `${row.description} ${formatCivilDate(row.on)}`.toLocaleLowerCase('pt-BR').includes(search),
    );
  });
  readonly date = formatCivilDate;
  readonly money = formatMoney;
  switch(mode: 'existing' | 'new') {
    this.mode.set(mode);
    this.error.set(null);
  }
  constructor() {
    afterNextRender(() =>
      document
        .querySelector<HTMLButtonElement>('fd-commitment-payment-form .payment-modes button')
        ?.focus({ preventScroll: true }),
    );
  }
  cancel(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.busy()) this.closed.emit();
  }
  async save() {
    if (this.busy()) return;
    this.error.set(null);
    let input: RegisterCommitmentPayment;
    try {
      const payment: RegisterCommitmentPayment['payment'] =
        this.mode() === 'existing'
          ? { mode: 'existing', movementId: this.selectedId() }
          : { mode: 'new', on: civilDate(this.on()), categoryId: this.chosenCategory() };
      const base = {
        commitmentId: this.draft().commitmentId,
        expectedToken: this.draft().token,
        payment,
      };
      const payload = JSON.stringify(base);
      if (this.attempt?.payload !== payload)
        this.attempt = { payload, requestId: crypto.randomUUID() };
      input = parseCommitmentPayment({ ...base, requestId: this.attempt.requestId });
      if (
        payment.mode === 'new' &&
        (payment.on <= this.account().openingOn || payment.on > this.draft().snapshot.asOf)
      )
        throw new Error('Escolha uma data dentro do histórico de caixa disponível.');
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Confira os campos.');
      return;
    }
    this.busy.set(true);
    try {
      const result = await window.finDesk!.storage.registerCommitmentPayment(input);
      if (!result.ok) throw new Error(result.error.message);
      this.catalogue.value.set(result.value.categories);
      this.catalogue.rules.set(result.value.rules);
      this.catalogue.merchants.set(result.value.merchants);
      this.context.snapshot.set(result.value.snapshot);
      this.paid.emit({ id: result.value.commitmentId, replayed: result.value.replayed });
    } catch (cause) {
      this.error.set(
        cause instanceof Error ? cause.message : 'Não foi possível registrar o pagamento.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
