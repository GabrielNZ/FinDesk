import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  effect,
  computed,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { civilDate, monthlyCivilDate } from '../../../../../domain/civil-date';
import { parseCreateCommitmentSeries } from '../../../../../application/commitment-series';
import { parseExpenseAmount } from '../../../../../application/expenses';
import { parseCreateCommitment } from '../../../../../application/commitment-creation';
import { parseEditCommitment } from '../../../../../application/commitment-editing';
import { FinanceContext } from '../finance-context.service';
import { CategoryStore } from '../statement/category-store.service';
import type {
  CreateCommitment,
  EditCommitment,
  CommitmentEditDraft,
  CreateCommitmentSeries,
} from '../../../../../shared/commitments';

@Component({
  selector: 'fd-commitment-form',
  imports: [FormsModule],
  templateUrl: './commitment-form.html',
  styleUrl: './commitment-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class CommitmentForm {
  readonly draft = input<CommitmentEditDraft | null>(null);
  readonly context = inject(FinanceContext);
  readonly catalogue = inject(CategoryStore);
  readonly closed = output<void>();
  readonly created = output<string>();
  readonly name = signal('');
  readonly amount = signal('');
  readonly dueOn = signal(this.context.snapshot()!.asOf as string);
  readonly accountId = signal(
    this.context.account()?.id ?? this.context.snapshot()!.facts.accounts[0]?.id ?? '',
  );
  readonly destination = signal('');
  readonly categoryId = signal<string | null>(null);
  readonly busy = signal(false);
  readonly frequency = signal<'once' | 'monthly' | 'annual'>('once');
  readonly until = signal('');
  readonly datePreview = computed(() => {
    if (this.frequency() === 'once') return [];
    try {
      const first = civilDate(this.dueOn()),
        until = this.until() ? civilDate(this.until()) : null;
      const base = Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - 1;
      const result: string[] = [];
      for (let index = 0; index < 3; index++) {
        const month = base + index * (this.frequency() === 'annual' ? 12 : 1),
          year = Math.floor(month / 12);
        if (year > 9999) break;
        const on = monthlyCivilDate(
          civilDate(
            `${String(year).padStart(4, '0')}-${String((month % 12) + 1).padStart(2, '0')}-01`,
          ),
          Number(first.slice(8, 10)),
        );
        if (until && on > until) break;
        result.push(on.split('-').reverse().join('/'));
      }
      return result;
    } catch {
      return [];
    }
  });
  readonly error = signal<string | null>(null);
  private attempt: { input: string; requestId: string } | null = null;
  readonly accounts = computed(() => {
    const draft = this.draft();
    const currency = draft?.snapshot.facts.commitments?.find(
      (item) => item.id === draft.commitmentId,
    )?.amount?.currency;
    return this.context
      .snapshot()!
      .facts.accounts.filter(
        (account) => !currency || account.openingBalance.currency === currency,
      );
  });

  constructor() {
    effect(() => {
      const draft = this.draft();
      const item = draft?.snapshot.facts.commitments?.find((row) => row.id === draft.commitmentId);
      if (!item) return;
      this.name.set(item.name);
      const minor = item.amount!.minorUnits;
      this.amount.set(`${Math.floor(minor / 100)},${String(minor % 100).padStart(2, '0')}`);
      this.dueOn.set(item.dueOn);
      this.accountId.set(item.accountId);
      this.destination.set(item.destination ?? '');
      this.categoryId.set(item.categoryId ?? null);
    });
    if (!this.catalogue.value()) void this.catalogue.load();
    afterNextRender(() =>
      document
        .querySelector<HTMLInputElement>('fd-commitment-form [name="name"]')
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
    let input: CreateCommitment | EditCommitment | CreateCommitmentSeries;
    try {
      const base = {
        accountId: this.accountId(),
        dueOn: civilDate(this.dueOn()),
        amountMinor: parseExpenseAmount(this.amount()),
        name: this.name().trim(),
        destination: this.destination().trim() || null,
        categoryId: this.categoryId(),
      };
      const serialized = JSON.stringify([base, this.frequency(), this.until()]);
      if (this.attempt?.input !== serialized)
        this.attempt = { input: serialized, requestId: crypto.randomUUID() };
      const draft = this.draft();
      input = draft
        ? parseEditCommitment({
            ...base,
            requestId: this.attempt.requestId,
            commitmentId: draft.commitmentId,
            expectedToken: draft.token,
          })
        : this.frequency() !== 'once'
          ? parseCreateCommitmentSeries({
              requestId: this.attempt.requestId,
              accountId: base.accountId,
              name: base.name,
              amountMinor: base.amountMinor,
              categoryId: base.categoryId,
              destination: base.destination,
              firstOn: base.dueOn,
              until: this.until() ? civilDate(this.until()) : null,
              frequency: this.frequency(),
            })
          : parseCreateCommitment({ ...base, requestId: this.attempt.requestId });
      if ('firstOn' in input && input.firstOn < this.context.snapshot()!.asOf)
        throw new Error(
          'O primeiro vencimento deve começar na referência da demonstração ou depois.',
        );
    } catch (cause) {
      this.error.set(cause instanceof Error ? cause.message : 'Revise os campos.');
      return;
    }
    this.busy.set(true);
    try {
      const result =
        'firstOn' in input
          ? await window.finDesk!.storage.createCommitmentSeries(parseCreateCommitmentSeries(input))
          : 'commitmentId' in input
            ? await window.finDesk!.storage.editCommitment(parseEditCommitment(input))
            : await window.finDesk!.storage.createCommitment(input);
      if (!result.ok) throw new Error(result.error.message);
      this.context.snapshot.set(result.value.snapshot);
      this.created.emit(result.value.commitmentId);
    } catch (cause) {
      this.error.set(
        cause instanceof Error ? cause.message : 'Não foi possível salvar o compromisso.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
