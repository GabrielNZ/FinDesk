/** Estruturas versionadas do agregado no disco; não é parser de importação. */
type Rule = (value: unknown) => boolean;
const text: Rule = (value) => typeof value === 'string';
const nullable =
  (rule: Rule): Rule =>
  (value) =>
    value === null || rule(value);
const oneOf =
  (...values: unknown[]): Rule =>
  (value) =>
    values.includes(value);
const integer: Rule = (value) => typeof value === 'number' && Number.isSafeInteger(value);
const shape =
  (fields: Record<string, Rule>): Rule =>
  (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    return (
      Object.keys(record).sort().join(',') === Object.keys(fields).sort().join(',') &&
      Object.entries(fields).every(([key, rule]) => rule(record[key]))
    );
  };
const list =
  (rule: Rule): Rule =>
  (value) =>
    Array.isArray(value) && value.every(rule);
const money = shape({ minorUnits: integer, currency: oneOf('BRL', 'USD') });
const origin = shape({
  kind: oneOf('manual', 'file', 'integration'),
  sourceId: text,
  externalId: nullable(text),
});
const movementBase = {
  id: text,
  accountId: text,
  on: text,
  delta: money,
  description: text,
  origin,
};
const movement: Rule = (value) => {
  if (!value || typeof value !== 'object') return false;
  const kind = (value as Record<string, unknown>)['kind'];
  switch (kind) {
    case 'income':
      return shape({ ...movementBase, kind: oneOf(kind), salaryId: nullable(text) })(value);
    case 'expense':
      return shape({
        ...movementBase,
        kind: oneOf(kind),
        categoryId: nullable(text),
        merchantId: nullable(text),
        subscriptionId: nullable(text),
      })(value);
    case 'own-transfer':
      return shape({
        ...movementBase,
        kind: oneOf(kind),
        transferId: text,
        counterpartAccountId: text,
      })(value);
    case 'invoice-payment':
      return shape({ ...movementBase, kind: oneOf(kind), invoiceId: text })(value);
    case 'investment-contribution':
      return shape({ ...movementBase, kind: oneOf(kind), investmentId: text })(value);
    default:
      return false;
  }
};

const factFields = {
  accounts: list(shape({ id: text, name: text, openingOn: text, openingBalance: money })),
  movements: list(movement),
  cards: list(
    shape({
      id: text,
      accountId: text,
      lastDigits: text,
      totalLimit: money,
      usedLimit: money,
      availableLimit: money,
      limitSource: text,
    }),
  ),
  purchases: list(
    shape({
      id: text,
      cardId: text,
      purchasedOn: text,
      total: money,
      installmentCount: integer,
      scheduleCoverage: oneOf('complete', 'partial'),
      categoryId: nullable(text),
      merchantId: text,
      subscriptionId: nullable(text),
      origin,
    }),
  ),
  invoices: list(
    shape({
      id: text,
      cardId: text,
      closesOn: text,
      dueOn: text,
      status: oneOf('open', 'closed', 'paid', 'future'),
      confirmedTotal: nullable(money),
      paidByMovementId: nullable(text),
    }),
  ),
  invoiceItems: list(
    shape({
      id: text,
      nature: oneOf('observed'),
      invoiceId: text,
      purchaseId: text,
      installmentNumber: integer,
      amount: money,
    }),
  ),
  salaries: list(shape({ id: text, accountId: text, expectedOn: text, expectedAmount: money })),
  subscriptions: list(
    shape({
      id: text,
      periodicity: oneOf('monthly', 'annual'),
      billingAmount: money,
      nextExpectedOn: text,
    }),
  ),
  coverage: list(
    shape({
      accountId: text,
      sourceId: text,
      range: shape({ start: text, end: text }),
      lastAttemptAt: text,
      lastSuccessAt: text,
      status: oneOf('current', 'incomplete', 'failed'),
    }),
  ),
};

const snapshotFields = {
  seedId: oneOf('demo-financas-v1'),
  asOf: text,
  timezone: oneOf('America/Sao_Paulo'),
};
const legacySnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(1),
  seedVersion: oneOf(1, 2, 3),
  facts: shape(factFields),
});
const refundFields = {
  ...factFields,
  cardRefunds: list(
    shape({
      nature: oneOf('observed'),
      id: text,
      purchaseId: text,
      invoiceId: text,
      on: text,
      amount: money,
      origin,
    }),
  ),
};
const refundSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(2),
  seedVersion: oneOf(4),
  facts: shape(refundFields),
});
const occurrenceFields = {
  id: text,
  name: text,
  accountId: text,
  dueOn: text,
  amount: nullable(money),
  paymentMovementId: nullable(text),
  origin,
};
const commitmentSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(3),
  seedVersion: oneOf(5),
  facts: shape({
    ...refundFields,
    commitments: list(
      shape({
        id: text,
        name: text,
        accountId: text,
        dueOn: text,
        amount: nullable(money),
        paymentMovementId: nullable(text),
        origin,
      }),
    ),
  }),
});
const currentSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(4),
  seedVersion: oneOf(6),
  facts: shape({
    ...refundFields,
    commitments: list(
      (value) =>
        shape({ ...occurrenceFields, seriesId: nullable(text) })(value) ||
        shape({
          ...occurrenceFields,
          seriesId: nullable(text),
          destination: nullable(text),
          categoryId: nullable(text),
        })(value),
    ),
    commitmentSeries: list(
      shape({
        id: text,
        accountId: text,
        destination: text,
        categoryId: nullable(text),
        frequency: oneOf('monthly', 'annual'),
        origin,
        priorHistory: list(
          shape({
            nature: oneOf('observed'),
            id: text,
            dueOn: text,
            amount: nullable(money),
            paidOn: nullable(text),
            origin,
          }),
        ),
      }),
    ),
  }),
});

const history = list(
  shape({
    nature: oneOf('observed'),
    id: text,
    dueOn: text,
    amount: nullable(money),
    paidOn: nullable(text),
    origin,
  }),
);
const seriesBase = {
  id: text,
  accountId: text,
  destination: text,
  categoryId: nullable(text),
  frequency: oneOf('monthly', 'annual'),
  origin,
  priorHistory: history,
};
const plannedFields = {
  ...occurrenceFields,
  nature: oneOf('planned'),
  seriesId: text,
  destination: nullable(text),
  categoryId: nullable(text),
};
const recurringOccurrence: Rule = (value) =>
  shape({ ...occurrenceFields, seriesId: nullable(text) })(value) ||
  shape({
    ...occurrenceFields,
    seriesId: nullable(text),
    destination: nullable(text),
    categoryId: nullable(text),
  })(value) ||
  shape(plannedFields)(value);
const scheduledSeriesFields = {
  ...seriesBase,
  destination: nullable(text),
  schedule: shape({ name: text, firstOn: text, until: nullable(text), amount: money }),
};
const recurringSeries: Rule = (value) =>
  shape(seriesBase)(value) || shape(scheduledSeriesFields)(value);
const recurringSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(5),
  seedVersion: oneOf(6),
  facts: shape({
    ...refundFields,
    commitments: list(recurringOccurrence),
    commitmentSeries: list(recurringSeries),
  }),
});
const managementFields = {
  endedOn: nullable(text),
  revisions: list(
    shape({
      id: text,
      from: text,
      name: text,
      amount: money,
      destination: nullable(text),
      categoryId: nullable(text),
    }),
  ),
};
const managedSeries: Rule = (value) =>
  recurringSeries(value) ||
  shape({ ...scheduledSeriesFields, management: shape(managementFields) })(value);
const managedFacts = (seriesRule: Rule) =>
  shape({
    ...refundFields,
    commitments: list(
      (value) =>
        recurringOccurrence(value) || shape({ ...plannedFields, ruleRevisionId: text })(value),
    ),
    commitmentSeries: list(seriesRule),
  });
const managedSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(6),
  seedVersion: oneOf(6),
  facts: managedFacts(managedSeries),
});
const pausedSnapshot = shape({
  ...snapshotFields,
  formatVersion: oneOf(7),
  seedVersion: oneOf(6),
  facts: managedFacts(
    (value) =>
      managedSeries(value) ||
      shape({
        ...scheduledSeriesFields,
        management: shape({
          ...managementFields,
          pauses: list(shape({ id: text, from: text, until: nullable(text) })),
        }),
      })(value),
  ),
});
export const snapshotShape: Rule = (value) =>
  legacySnapshot(value) ||
  refundSnapshot(value) ||
  commitmentSnapshot(value) ||
  currentSnapshot(value) ||
  recurringSnapshot(value) ||
  managedSnapshot(value) ||
  pausedSnapshot(value);
