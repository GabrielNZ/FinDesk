import { civilDate } from '../domain/civil-date';
import { money } from '../domain/money';
import type { DemoSnapshot } from '../shared/storage-api';
import type {
  CreateSubscription,
  EditSubscription,
  SubscriptionProfile,
  SubscriptionCatalogue,
  SubscriptionCreated,
} from '../shared/subscriptions';
import { parseSubscriptionCatalogue } from './subscriptions';

export const MAX_SUBSCRIPTION_PNG = 1_200_000;
export function parseSubscriptionId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}$/.test(value))
    throw new RangeError('Assinatura inválida.');
  return value;
}
export function parseCreateSubscription(value: unknown): CreateSubscription {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RangeError('Pedido inválido.');
  const data = value as Record<string, unknown>;
  if (
    Object.keys(data).sort().join(',') !==
    'accountId,amountMinor,imagePng,name,nextExpectedOn,paymentId,paymentKind,periodicity,requestId'
  )
    throw new RangeError('Campos inválidos.');
  if (
    typeof data['requestId'] !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      data['requestId'],
    )
  )
    throw new RangeError('Identificador inválido.');
  if (
    typeof data['name'] !== 'string' ||
    !data['name'].trim() ||
    data['name'].trim().length > 100 ||
    /\p{Cc}/u.test(data['name'])
  )
    throw new RangeError('Informe um nome com até 100 caracteres.');
  if (
    !['account', 'card'].includes(data['paymentKind'] as string) ||
    !['monthly', 'annual'].includes(data['periodicity'] as string)
  )
    throw new RangeError('Pagamento ou periodicidade inválidos.');
  if (!Number.isSafeInteger(data['amountMinor']) || (data['amountMinor'] as number) <= 0)
    throw new RangeError('Informe um valor positivo.');
  const image = data['imagePng'];
  if (
    image !== null &&
    (typeof image !== 'string' ||
      image.length > Math.ceil(MAX_SUBSCRIPTION_PNG / 3) * 4 ||
      image.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image) ||
      !image.startsWith('iVBORw0KGgo'))
  )
    throw new RangeError('Imagem PNG inválida ou muito grande.');
  return {
    requestId: data['requestId'],
    name: data['name'].trim(),
    accountId: parseSubscriptionId(data['accountId']),
    paymentId: parseSubscriptionId(data['paymentId']),
    paymentKind: data['paymentKind'] as CreateSubscription['paymentKind'],
    periodicity: data['periodicity'] as CreateSubscription['periodicity'],
    amountMinor: data['amountMinor'] as number,
    nextExpectedOn: civilDate(data['nextExpectedOn'] as string),
    imagePng: image as string | null,
  };
}
export function parseEditSubscription(value: unknown): EditSubscription {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RangeError('Pedido inválido.');
  const { subscriptionId, expectedRevision, imageAction, ...fields } = value as Record<
    string,
    unknown
  >;
  const input = parseCreateSubscription(fields);
  if (
    typeof expectedRevision !== 'number' ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0 ||
    (imageAction !== 'keep' && imageAction !== 'replace' && imageAction !== 'remove') ||
    (imageAction === 'replace') !== (input.imagePng !== null)
  )
    throw new RangeError('Edição inválida.');
  return {
    ...input,
    subscriptionId: parseSubscriptionId(subscriptionId),
    expectedRevision,
    imageAction,
  };
}

export function canEditSubscription(profile: SubscriptionProfile) {
  return (
    profile.origin.kind === 'manual' && profile.origin.sourceId === 'findesk-manual-subscription'
  );
}

function subscriptionFact(snapshot: DemoSnapshot, input: CreateSubscription, id: string) {
  const account = snapshot.facts.accounts.find((item) => item.id === input.accountId);
  const card = snapshot.facts.cards.find((item) => item.id === input.paymentId);
  if (
    !account ||
    input.nextExpectedOn < snapshot.asOf ||
    (input.paymentKind === 'account'
      ? input.paymentId !== account.id
      : !card ||
        card.accountId !== account.id ||
        card.totalLimit.currency !== account.openingBalance.currency)
  )
    throw new RangeError('Conta, cartão ou data incompatíveis.');
  return {
    id,
    periodicity: input.periodicity,
    billingAmount: money(input.amountMinor, account.openingBalance.currency),
    nextExpectedOn: civilDate(input.nextExpectedOn),
  };
}

export function planSubscriptionEdit(
  snapshot: DemoSnapshot,
  catalogue: SubscriptionCatalogue,
  value: EditSubscription,
): SubscriptionCreated {
  const input = parseEditSubscription(value);
  const id = input.subscriptionId;
  const profile = parseSubscriptionCatalogue(catalogue, snapshot).services.find(
    (item) => item.id === id,
  );
  const current = snapshot.facts.subscriptions.find((item) => item.id === id);
  const fact = subscriptionFact(snapshot, input, id);
  if (
    !profile ||
    !canEditSubscription(profile) ||
    (profile.revision ?? 0) !== input.expectedRevision ||
    current?.billingAmount.currency !== fact.billingAmount.currency
  )
    throw new RangeError('Assinatura incompatível com a edição.');
  const nextSnapshot = {
    ...snapshot,
    facts: {
      ...snapshot.facts,
      subscriptions: snapshot.facts.subscriptions.map((item) => (item.id === id ? fact : item)),
    },
  };
  const hasImage = input.imageAction === 'keep' ? !!profile.image : input.imageAction === 'replace';
  const updated: SubscriptionProfile = {
    id,
    name: input.name,
    origin: profile.origin,
    status: profile.status,
    revision: input.expectedRevision + 1,
    payment: { kind: input.paymentKind, id: input.paymentId },
    ...(hasImage ? { image: 'local' } : {}),
  };
  const nextCatalogue = parseSubscriptionCatalogue(
    {
      ...catalogue,
      services: catalogue.services.map((item) => (item.id === id ? updated : item)),
    },
    nextSnapshot,
  );
  return { subscriptionId: id, snapshot: nextSnapshot, catalogue: nextCatalogue };
}

export function planSubscription(
  snapshot: DemoSnapshot,
  catalogue: SubscriptionCatalogue,
  value: CreateSubscription,
  id: string,
): SubscriptionCreated {
  const input = parseCreateSubscription(value);
  parseSubscriptionId(id);
  parseSubscriptionCatalogue(catalogue, snapshot);
  if (
    catalogue.services.length >= 1000 ||
    snapshot.facts.subscriptions.some((item) => item.id === id)
  )
    throw new RangeError('Limite de assinaturas ou identificador inválido.');
  const nextSnapshot: DemoSnapshot = {
    ...snapshot,
    facts: {
      ...snapshot.facts,
      subscriptions: [...snapshot.facts.subscriptions, subscriptionFact(snapshot, input, id)],
    },
  };
  const nextCatalogue = parseSubscriptionCatalogue(
    {
      ...catalogue,
      services: [
        ...catalogue.services,
        {
          id,
          name: input.name,
          status: 'active',
          payment: { kind: input.paymentKind, id: input.paymentId },
          origin: {
            kind: 'manual',
            sourceId: 'findesk-manual-subscription',
            externalId: input.requestId,
          },
          ...(input.imagePng ? { image: 'local' } : {}),
        },
      ],
    },
    nextSnapshot,
  );
  return { subscriptionId: id, snapshot: nextSnapshot, catalogue: nextCatalogue };
}
