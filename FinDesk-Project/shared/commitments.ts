import type { CivilDate } from '../domain/civil-date';
import type { DemoSnapshot } from './storage-api';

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

export interface CommitmentCreated {
  readonly commitmentId: string;
  readonly snapshot: DemoSnapshot;
}

export interface CommitmentEditDraft extends CommitmentCreated {
  readonly token: string;
}

export interface EditCommitment extends CreateCommitment {
  readonly commitmentId: string;
  readonly expectedToken: string;
}
