import type { UserRole } from '@orbit360/contract';

/**
 * The set-up of a new organisation, as pure rules: which steps a person
 * walks, which of them the organisation's own data already shows done, where
 * the wizard opens when it is come back to, and whether Home still has a
 * checklist to show. Nothing here reads or keeps anything.
 *
 * The work is three steps: people, a survey, a cycle. Before them a super
 * administrator says how the organisation is structured: its own levels, or
 * none. Data protection was settled at registration, so it is a step only
 * for an organisation that still owes something there: an officer, or the
 * agreement now in force.
 */
export const SETUP_STEPS = [
  'protection',
  'structure',
  'people',
  'survey',
  'cycle',
] as const;
export type SetupStepKey = (typeof SETUP_STEPS)[number];

/** Where the wizard stands: on its first screen, on a step, or on its last screen. */
export type SetupPlace = 'welcome' | SetupStepKey | 'finish';

export function isPlace(value: unknown): value is SetupPlace {
  return (
    value === 'welcome' ||
    value === 'finish' ||
    (SETUP_STEPS as readonly unknown[]).includes(value)
  );
}

/** What the organisation's own data says. `null`: it could not be read, which is never taken as done. */
export interface SetupFacts {
  /** A data protection officer is named. */
  readonly hasOfficer: boolean | null;
  /** The agreement now in force is accepted. */
  readonly agreed: boolean | null;
  /** The structure has been decided: some levels, or none. */
  readonly structured: boolean | null;
  /** People in the organisation, the founder included. */
  readonly people: number | null;
  /** Published surveys: what a cycle can use. */
  readonly surveys: number | null;
  /** Surveys of any kind, drafts included. */
  readonly drafts: number | null;
  readonly cycles: number | null;
}

export const NOTHING_KNOWN: SetupFacts = {
  hasOfficer: null,
  agreed: null,
  structured: null,
  people: null,
  surveys: null,
  drafts: null,
  cycles: null,
};

export type SetupStepState = 'done' | 'skipped' | 'todo';

export interface SetupStep {
  readonly key: SetupStepKey;
  readonly state: SetupStepState;
}

export interface SetupProgress {
  readonly steps: readonly SetupStep[];
  readonly doneCount: number;
  /** The first step neither done nor passed over; null when none is left. */
  readonly next: SetupStepKey | null;
  /** The first step not done, passed over or not; null when every one is done. */
  readonly open: SetupStepKey | null;
  /** Every step is done: Home has nothing left to list. */
  readonly complete: boolean;
}

/** True where the organisation owes something under data protection: only a super administrator can settle it. */
export function owesProtection(facts: SetupFacts): boolean {
  return facts.hasOfficer === false || facts.agreed === false;
}

/**
 * The steps a role walks, in order. Nobody below an administrator has any;
 * the structure is a super administrator's to decide, and data protection
 * is walked only by a super administrator, and only where something is owed.
 */
export function stepsFor(
  role: UserRole | null,
  withProtection = false,
): readonly SetupStepKey[] {
  if (role !== 'SUPER_ADMIN' && role !== 'HR_ADMIN') {
    return [];
  }
  return SETUP_STEPS.filter((step) =>
    step === 'protection'
      ? withProtection && role === 'SUPER_ADMIN'
      : step !== 'structure' || role === 'SUPER_ADMIN',
  );
}

/** Whether the organisation's own data shows a step done. */
export function isDone(step: SetupStepKey, facts: SetupFacts): boolean {
  switch (step) {
    case 'protection':
      return facts.hasOfficer === true && facts.agreed === true;
    case 'structure':
      return facts.structured === true;
    case 'people':
      // The founder alone is nobody to review.
      return (facts.people ?? 0) > 1;
    case 'survey':
      // A draft is not yet a survey a cycle can use.
      return (facts.surveys ?? 0) > 0;
    case 'cycle':
      return (facts.cycles ?? 0) > 0;
  }
}

/** Where things stand. A step the data shows done is done, whatever was passed over. */
export function progressOf(
  facts: SetupFacts,
  skipped: readonly string[],
  role: UserRole | null,
  withProtection = false,
): SetupProgress {
  const steps = stepsFor(role, withProtection).map((key): SetupStep => ({
    key,
    state: isDone(key, facts)
      ? 'done'
      : skipped.includes(key)
        ? 'skipped'
        : 'todo',
  }));
  return {
    steps,
    doneCount: steps.filter((step) => step.state === 'done').length,
    next: steps.find((step) => step.state === 'todo')?.key ?? null,
    open: steps.find((step) => step.state !== 'done')?.key ?? null,
    complete: steps.every((step) => step.state === 'done'),
  };
}

/**
 * Where the wizard opens: at the step it was left at while that step is
 * still to do, otherwise at the first step to do, otherwise at the end. A
 * set-up nobody has begun opens on its first screen.
 */
export function resumeAt(
  progress: SetupProgress,
  leftAt: string | null,
): SetupPlace {
  const left = progress.steps.find((step) => step.key === leftAt);
  if (left && left.state !== 'done') {
    return left.key;
  }
  const begun =
    leftAt !== null ||
    progress.steps.some(
      (step) =>
        step.state === 'skipped' ||
        // What was settled before the set-up began is no sign that it has.
        (step.state === 'done' &&
          step.key !== 'protection' &&
          step.key !== 'structure'),
    );
  return begun ? (progress.next ?? 'finish') : 'welcome';
}

/** The place after one, and the place before it; the end follows the last step. */
export function placeAfter(
  place: SetupPlace,
  steps: readonly SetupStepKey[],
): SetupPlace {
  if (place === 'welcome') {
    return steps[0] ?? 'finish';
  }
  const at = place === 'finish' ? -1 : steps.indexOf(place);
  return at < 0 || at === steps.length - 1 ? 'finish' : steps[at + 1];
}

export function placeBefore(
  place: SetupPlace,
  steps: readonly SetupStepKey[],
): SetupPlace | null {
  if (place === 'welcome') {
    return null;
  }
  const at = place === 'finish' ? steps.length : steps.indexOf(place);
  return at <= 0 ? null : steps[at - 1];
}

/** Whether Home lists the set-up: there is something left, and it was not put away. */
export function checklistShown(
  progress: SetupProgress,
  putAway: boolean,
): boolean {
  return progress.steps.length > 0 && !progress.complete && !putAway;
}
