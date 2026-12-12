import type { CoachProvider } from '@orbit360/contract';
import type { CycleRow, ReadState } from '../state';

/**
 * What the test-only backend keeps of the AI coach: the organisation's
 * switch and support contact, and each cycle's own flag. There is no
 * provider behind it: a scripted stand-in answers, so that the journeys can
 * walk the conversation with no network and no key.
 */

export interface KeptCoach {
  /** The operator has made the coach available to the organisation. */
  readonly allowed: boolean;
  readonly on: boolean;
  readonly supportContact: string | null;
  readonly editCounter: number;
}

/** In the test-only build the coach is there to be switched on, and is off. */
const BEGIN: KeptCoach = {
  allowed: true,
  on: false,
  supportContact: null,
  editCounter: 0,
};

export const keptCoachOf = (state: ReadState): KeptCoach =>
  (state.settings['coach'] as KeptCoach | undefined) ?? BEGIN;

/** Who "runs the model" in the test-only build: nobody. The notices read as they will with a provider. */
export const STAND_IN_PROVIDER: CoachProvider = {
  providerName: 'Groq',
  providerPlaces: 'the United States and other countries where Groq operates',
  retentionLine:
    'Groq does not keep them, except that it may hold a request for up to 30 days to investigate a fault or abuse, or longer where the law requires it to',
};

/** A cycle's own flag. */
export const cycleCoachOf = (cycle: CycleRow): boolean => cycle.coach === true;

/** Whether readers of the cycle's reports are offered the coach: both switches, the organisation's first. */
export const coachOfferedIn = (state: ReadState, cycle: CycleRow): boolean => {
  const kept = keptCoachOf(state);
  return kept.allowed && kept.on && cycleCoachOf(cycle);
};
