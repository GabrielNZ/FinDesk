import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  output,
  DestroyRef,
  afterNextRender,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceContext } from '../finance-context.service';
import { parseExpenseAmount } from '../../../../../application/expenses';
import { parseCreateSubscription } from '../../../../../application/subscription-creation';
import { money, divideForDisplay } from '../../../../../domain/money';
import { formatMoney, formatCivilDate } from '../../../../../application/finance-context';
import { civilDate } from '../../../../../domain/civil-date';
import type { SubscriptionCreated } from '../../../../../shared/subscriptions';

@Component({
  selector: 'fd-subscription-form',
  imports: [FormsModule],
  templateUrl: './subscription-form.html',
  styleUrl: './subscription-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'cancel($event)' },
})
export class SubscriptionForm {
  readonly context = inject(FinanceContext);
  private readonly destroy = inject(DestroyRef);
  readonly closed = output<void>();
  readonly created = output<SubscriptionCreated>();
  readonly name = signal('');
  readonly amount = signal('');
  readonly periodicity = signal<'monthly' | 'annual'>('monthly');
  readonly nextOn = signal(this.context.snapshot()!.asOf as string);
  readonly accountId = signal(
    this.context.account()?.id ?? this.context.snapshot()!.facts.accounts[0]!.id,
  );
  readonly paymentKind = signal<'account' | 'card'>('account');
  readonly cardId = signal('');
  readonly image = signal<string | null>(null);
  readonly imageBusy = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly imageError = signal('');
  private imageRevision = 0;
  private requestId = crypto.randomUUID();
  private payload = '';
  readonly account = computed(() =>
    this.context.snapshot()!.facts.accounts.find((item) => item.id === this.accountId())!,
  );
  readonly cards = computed(() =>
    this.context.snapshot()!.facts.cards.filter((item) => item.accountId === this.accountId()),
  );
  readonly initials = computed(
    () =>
      this.name()
        .trim()
        .split(/\s+/u)
        .slice(0, 2)
        .map((word) => Array.from(word)[0] ?? '')
        .join('')
        .toLocaleUpperCase('pt-BR') || 'AS',
  );
  readonly preview = computed(() => {
    try {
      const value = money(
        parseExpenseAmount(this.amount()),
        this.account().openingBalance.currency,
      );
      return {
        value: formatMoney(value),
        equivalent: formatMoney(divideForDisplay(value, this.periodicity() === 'annual' ? 12 : 1)),
      };
    } catch {
      return null;
    }
  });
  readonly date = (value: string) => {
    try {
      return formatCivilDate(civilDate(value));
    } catch {
      return 'Confira a data';
    }
  };
  constructor() {
    afterNextRender(() =>
      document
        .querySelector<HTMLInputElement>('fd-subscription-form input[name="name"]')
        ?.focus({ preventScroll: true }),
    );
  }
  chooseAccount(id: string) {
    this.accountId.set(id);
    this.paymentKind.set('account');
    this.cardId.set('');
  }
  removeImage() {
    this.imageRevision++;
    this.image.set(null);
    this.imageBusy.set(false);
    this.imageError.set('');
  }
  async chooseImage(event: Event) {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const revision = ++this.imageRevision;
    this.imageError.set('');
    this.imageBusy.set(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Escolha PNG ou JPG de até 5 MB.');
      const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => header[i] === v);
      const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
      if (!png && !jpeg) throw new Error('Escolha uma imagem PNG ou JPG.');
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const scale = Math.min(1, 512 / bitmap.width, 512 / bitmap.height);
        const width = bitmap.width * scale,
          height = bitmap.height * scale;
        canvas
          .getContext('2d')!
          .drawImage(bitmap, (512 - width) / 2, (512 - height) / 2, width, height);
        const image = canvas.toDataURL('image/png').split(',')[1]!;
        if (!this.destroy.destroyed && revision === this.imageRevision) this.image.set(image);
      } finally {
        bitmap.close();
      }
    } catch (cause) {
      if (!this.destroy.destroyed && revision === this.imageRevision)
        this.imageError.set(
          cause instanceof Error ? cause.message : 'Não foi possível abrir a imagem.',
        );
    } finally {
      if (!this.destroy.destroyed && revision === this.imageRevision) this.imageBusy.set(false);
    }
  }
  cancel(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.busy()) this.closed.emit();
  }
  async save() {
    if (this.busy() || this.imageBusy()) return;
    this.error.set('');
    try {
      const raw = {
        name: this.name(),
        accountId: this.accountId(),
        paymentKind: this.paymentKind(),
        paymentId: this.paymentKind() === 'account' ? this.accountId() : this.cardId(),
        periodicity: this.periodicity(),
        amountMinor: parseExpenseAmount(this.amount()),
        nextExpectedOn: this.nextOn(),
        imagePng: this.image(),
      };
      const serialized = JSON.stringify(raw);
      if (this.payload && this.payload !== serialized) this.requestId = crypto.randomUUID();
      this.payload = serialized;
      const input = parseCreateSubscription({ ...raw, requestId: this.requestId });
      if (input.nextExpectedOn < this.context.snapshot()!.asOf)
        throw new Error('A próxima cobrança deve começar na referência da demonstração ou depois.');
      this.busy.set(true);
      const result = await window.finDesk!.storage.createSubscription(input);
      if (this.destroy.destroyed) return;
      if (!result.ok) throw new Error(result.error.message);
      this.created.emit(result.value);
    } catch (cause) {
      if (!this.destroy.destroyed)
        this.error.set(
          cause instanceof Error ? cause.message : 'Não foi possível salvar a assinatura.',
        );
    } finally {
      if (!this.destroy.destroyed) this.busy.set(false);
    }
  }
}
