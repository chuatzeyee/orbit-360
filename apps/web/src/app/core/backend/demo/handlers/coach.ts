import {
  COACH_HISTORY_MAX,
  COACH_MESSAGE_MAX,
  COACH_SUPPORT_CONTACT_MAX,
  type CoachMeter,
  type CoachSettings,
  type CoachStatus,
  type CoachTurn,
  type CoachTurnRequest,
  type CycleDetail,
  type SaveCoachSettingsRequest,
  type SetCycleCoachRequest,
} from '@orbit360/contract';
import { Refusal, invalid } from '../../answers';
import { read, write } from '../context';
import {
  STAND_IN_PROVIDER,
  coachOfferedIn,
  keptCoachOf,
  type KeptCoach,
} from '../logic/coach';
import { standInTurn } from '../logic/coach-stand-in';
import { cycleOf, cycleRefusal, detailOf } from '../logic/cycle-reads';
import {
  buildReportOf,
  decideReleasedAccess,
  reportSubjectOf,
  type ReportSubject,
} from '../logic/report-read';
import {
  aCount,
  nullOr,
  readBody,
  textUpTo,
  type Check,
} from '../logic/request-body';
import type { ModuleRoutes } from '../registry';
import type { CycleRow, ReadState, UserRow } from '../state';

/**
 * The AI coach in the test-only backend: the organisation's switch, a draft
 * cycle's switch, and a reader's conversation, which a scripted stand-in
 * answers over the reader's own released report. Nothing here calls a model
 * or the network, and nothing of a conversation is kept.
 */

const trueOrFalse: Check = (value, path, faults) => {
  if (typeof value !== 'boolean') {
    faults.push({ path, message: 'Must be true or false.' });
  }
};

function settingsOf(state: ReadState): CoachSettings {
  const kept = keptCoachOf(state);
  return {
    available: true,
    allowed: kept.allowed,
    on: kept.on,
    supportContact: kept.supportContact,
    ...STAND_IN_PROVIDER,
    editCounter: kept.editCounter,
  };
}

/** The caller's own released report of the cycle, or nothing: a manager and an administrator have none here. */
function ownReportOf(
  state: ReadState,
  cycleId: string,
  me: UserRow,
): ReportSubject | null {
  const subject = reportSubjectOf(state, cycleId, me.id);
  return subject !== null &&
    subject.ratee.id === me.id &&
    decideReleasedAccess(me.id, subject) === 'GIVEN'
    ? subject
    : null;
}

/** What the stand-in remembers until the page is loaded again: turns by person and day, and one "busy". */
const turnsKey = (me: UserRow, today: string): string =>
  `coach.turns.${me.id}.${today}`;
const BUSY_KEY = 'coach.busy';

export const coachRoutes: ModuleRoutes = {
  'GET /coach/settings': read(
    'SUPER_ADMIN',
    ({ state }): CoachSettings => settingsOf(state),
  ),

  'PUT /coach/settings': write('SUPER_ADMIN', (context): CoachSettings => {
    const request = readBody<SaveCoachSettingsRequest>(context.body, {
      on: trueOrFalse,
      supportContact: nullOr(textUpTo(COACH_SUPPORT_CONTACT_MAX)),
      editCounter: aCount,
    });
    const kept = keptCoachOf(context.state);
    if (request.editCounter !== kept.editCounter) {
      throw new Refusal('CONFLICT', 'This was changed since you opened it.', {
        reason: 'STALE',
        editCounter: kept.editCounter,
      });
    }
    const supportContact = request.supportContact?.trim() || null;
    if (request.on && !kept.allowed) {
      throw new Refusal('FORBIDDEN', 'The coach is not available here.');
    }
    if (request.on && supportContact === null) {
      throw invalid('supportContact', 'Enter a support contact.');
    }
    const next: KeptCoach = {
      ...kept,
      on: request.on,
      supportContact,
      editCounter: kept.editCounter + 1,
    };
    context.state.settings = { ...context.state.settings, coach: next };
    return settingsOf(context.state);
  }),

  // Yesterday, as a band. The stand-in counts nothing from one day to the next.
  'GET /coach/meter': read(
    'SUPER_ADMIN',
    (): CoachMeter => ({ band: 0, serviceLimitReached: false }),
  ),

  // The coach for a draft cycle, where the organisation has switched it on. Fixed once the cycle starts.
  'PUT /cycles/:cycleId/coach': write('HR_ADMIN', (context): CycleDetail => {
    const { state, params, today } = context;
    const cycle = cycleOf(state, params['cycleId']);
    if (cycle.status !== 'DRAFT') {
      throw cycleRefusal('CYCLE_NOT_DRAFT', { status: cycle.status });
    }
    const { on } = readBody<SetCycleCoachRequest>(context.body, {
      on: trueOrFalse,
    });
    const kept = keptCoachOf(state);
    if (on && !(kept.allowed && kept.on && kept.supportContact)) {
      throw new Refusal(
        'CONFLICT',
        'Switch the coach on for the organisation first.',
      );
    }
    const changed: CycleRow = { ...cycle, coach: on };
    state.cycles = state.cycles.map((each) =>
      each.id === cycle.id ? changed : each,
    );
    return detailOf(state, changed, today);
  }),

  'GET /coach/cycles/:cycleId/status': read(
    'SIGNED_IN',
    ({ state, params, me }): CoachStatus => {
      const cycle = state.cycles.find(({ id }) => id === params['cycleId']);
      const offered =
        cycle !== undefined &&
        coachOfferedIn(state, cycle) &&
        ownReportOf(state, cycle.id, me) !== null;
      return offered
        ? {
            offered,
            ...STAND_IN_PROVIDER,
            supportContact: keptCoachOf(state).supportContact,
          }
        : { offered };
    },
  ),

  'POST /coach/cycles/:cycleId/turn': read(
    'SIGNED_IN',
    ({ state, params, me, body, today, memory }): CoachTurn => {
      const cycle = state.cycles.find(({ id }) => id === params['cycleId']);
      if (!cycle || !coachOfferedIn(state, cycle)) {
        return { kind: 'REFUSED', code: 'COACH_OFF' };
      }
      const subject = ownReportOf(state, cycle.id, me);
      if (subject === null) {
        return { kind: 'REFUSED', code: 'REPORT_NOT_FOUND' };
      }
      const request = body as Partial<CoachTurnRequest> | null;
      const history = Array.isArray(request?.history) ? request.history : null;
      const message = request?.message ?? null;
      if (
        history === null ||
        history.length > COACH_HISTORY_MAX ||
        (message !== null &&
          (typeof message !== 'string' || message.length > COACH_MESSAGE_MAX))
      ) {
        return { kind: 'REFUSED', code: 'COACH_BAD_REQUEST' };
      }
      const key = turnsKey(me, today);
      const turnsToday = (memory.get(key) as number | undefined) ?? 0;
      const turn = standInTurn(
        buildReportOf(state, subject),
        { message, choice: request?.choice ?? null, history },
        { turnsToday, wasBusy: memory.get(BUSY_KEY) === true },
      );
      memory.set(
        BUSY_KEY,
        turn.kind === 'REFUSED' && turn.code === 'COACH_BUSY',
      );
      if (turn.kind === 'REPLY') {
        memory.set(key, turnsToday + 1);
      }
      return turn;
    },
  ),

  // Yes or no, and nothing else. The stand-in counts neither.
  'POST /coach/cycles/:cycleId/useful': read('SIGNED_IN', (): null => null),
};
