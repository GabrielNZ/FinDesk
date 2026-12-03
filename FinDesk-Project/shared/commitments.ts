import type { CivilDate } from '../domain/civil-date';
import type { DemoSnapshot } from './storage-api';
import type { CategoryState } from './categories';
import type { RuleCatalogue } from './category-rules';
import type { MerchantCatalogue } from './expenses';

export interface CommitmentPreferences {
  readonly version: 1;
  readonly period: 'finance' | 'next-30-days';
  readonly view: 'split' | 'list' | 'calendar';
}

export interface CreateCommitment {
  readonly requestId: string;
  readonly accountId: string;
  readonly dueOn: CivilDate;
  readonly amountMinor: number;
  readonly name: string;
  readonly destination: string | null;
  readonly categoryId: string | null;
}
export interface CreateCommitmentSeries extends Omit<CreateCommitment, 'dueOn'> {
  readonly firstOn: CivilDate;
  readonly until: CivilDate | null;
  readonly frequency: 'monthly' | 'annual';
}

export interface CommitmentCreated {
  readonly commitmentId: string;
  readonly snapshot: DemoSnapshot;
}

export interface CommitmentSeriesDraft {
  readonly seriesId: string;
  readonly snapshot: DemoSnapshot;
  readonly token: string;
}
export interface ChangeCommitmentSeries {
  readonly seriesId: string;
  readonly requestId: string;
  readonly expectedToken: string;
  readonly change:
    | {
        readonly mode: 'edit';
        readonly from: CivilDate;
        readonly name: string;
        readonly amountMinor: number;
        readonly destination: string | null;
        readonly categoryId: string | null;
      }
    | { readonly mode: 'end'; readonly until: CivilDate }
    | { readonly mode: 'pause' | 'resume'; readonly from: CivilDate };
}
export interface CommitmentSeriesChanged extends CommitmentSeriesDraft {
  readonly replayed: boolean;
}

export interface CommitmentEditDraft extends CommitmentCreated {
  readonly token: string;
}

export interface EditCommitment extends CreateCommitment {
  readonly commitmentId: string;
  readonly expectedToken: string;
}

export interface CommitmentPaymentDraft extends CommitmentEditDraft {
  readonly candidateIds: readonly string[];
  readonly categories: CategoryState;
  readonly rules: RuleCatalogue;
  readonly merchants: MerchantCatalogue;
}
export interface RegisterCommitmentPayment {
  readonly requestId: string;
  readonly commitmentId: string;
  readonly expectedToken: string;
  readonly payment:
    | { readonly mode: 'existing'; readonly movementId: string }
    | { readonly mode: 'new'; readonly on: CivilDate; readonly categoryId: string | null };
}
export interface CommitmentPaymentResult extends CommitmentCreated {
  readonly movementId: string | null;
  readonly replayed: boolean;
  readonly categories: CategoryState;
  readonly rules: RuleCatalogue;
  readonly merchants: MerchantCatalogue;
}
export interface CommitmentPaymentCorrectionDraft extends CommitmentPaymentDraft {
  readonly currentMovementId: string;
}
export interface CorrectCommitmentPayment {
  readonly requestId: string;
  readonly commitmentId: string;
  readonly expectedToken: string;
  readonly correction:
    { readonly mode: 'replace'; readonly movementId: string } | { readonly mode: 'unlink' };
}
