import {
  COACH_HISTORY_MAX,
  COACH_MESSAGE_MAX,
  COACH_METER_BANDS,
  isCoachChoice,
  type CoachHistoryItem,
  type CoachMeter,
  type CoachMeterBand,
  type CoachSettings,
  type CoachStatus,
  type CoachTurn,
  type CycleDetail,
} from '@orbit360/contract';
import { askCoach } from '../../../coach/coach.client';
import { coachReplyFrom } from '../../../coach/coach-answer';
import { fieldsOf, type Asked, type Built } from '../context';

/**
 * The AI coach on the platform. The switches, the meter and the status are
 * each one function of the database, which checks and refuses. A turn of the
 * conversation is the one operation that does not call the database: it goes
 * to the function that holds the provider's key, with the caller's own token.
 */

const cycleId = (asked: Asked) => ({ cycle_id: asked.params['cycleId'] });

export const coachSettings: Built = (asked) =>
  asked.call<CoachSettings>('coach_settings');

export const saveCoachSettings: Built = (asked) => {
  const { editCounter, ...body } = fieldsOf(asked.body);
  return asked.call<CoachSettings>('save_coach_settings', {
    body: JSON.stringify(body),
    edit_counter: editCounter,
  });
};

const isBand = (value: unknown): value is CoachMeterBand =>
  (COACH_METER_BANDS as readonly unknown[]).includes(value);

/** Yesterday's use as a band. Whatever else the database sends is left behind: a page is given no count. */
export const coachMeter: Built = async (asked): Promise<CoachMeter> => {
  const read = fieldsOf(await asked.call('coach_meter'));
  return {
    band: isBand(read['band']) ? read['band'] : null,
    serviceLimitReached: read['serviceLimitReached'] === true,
  };
};

/** The coach for a draft cycle. Fixed once the cycle starts. */
export const setCycleCoach: Built = (asked) =>
  asked.call<CycleDetail>('set_cycle_coach', {
    ...cycleId(asked),
    coach: fieldsOf(asked.body)['on'] === true,
  });

export const coachStatus: Built = (asked) =>
  asked.call<CoachStatus>('coach_status', cycleId(asked));

export const coachUseful: Built = async (asked) => {
  await asked.call('coach_useful', {
    ...cycleId(asked),
    useful: fieldsOf(asked.body)['useful'] === true,
  });
  return null;
};

const BAD_REQUEST: CoachTurn = { kind: 'REFUSED', code: 'COACH_BAD_REQUEST' };

/** The history as the function takes it, or `null` where it is not one. Nothing malformed is sent. */
function historyFrom(value: unknown): CoachHistoryItem[] | null {
  if (!Array.isArray(value) || value.length > COACH_HISTORY_MAX) {
    return null;
  }
  const items: CoachHistoryItem[] = [];
  for (const each of value) {
    const item = fieldsOf(each);
    if (item['role'] === 'reader' && typeof item['text'] === 'string') {
      items.push({ role: 'reader', text: item['text'] });
      continue;
    }
    const reply = coachReplyFrom(item['reply']);
    if (
      item['role'] !== 'coach' ||
      reply === null ||
      typeof item['signature'] !== 'string'
    ) {
      return null;
    }
    items.push({ role: 'coach', reply, signature: item['signature'] });
  }
  return items;
}

/**
 * One turn. The answer is always data: a reply, or the reason there is none,
 * which the page has its own words for. The request names the organisation
 * and the cycle and nobody: the function reads the caller's own report.
 */
export const coachTurn: Built = async (asked): Promise<CoachTurn> => {
  const body = fieldsOf(asked.body);
  const message =
    typeof body['message'] === 'string' ? body['message'].trim() : null;
  const choice = isCoachChoice(body['choice']) ? body['choice'] : null;
  const history = historyFrom(body['history'] ?? []);
  if (
    history === null ||
    (message === null) === (choice === null) ||
    (message !== null &&
      (message === '' || message.length > COACH_MESSAGE_MAX))
  ) {
    return BAD_REQUEST;
  }
  return askCoach(
    { config: asked.config, auth: asked.auth, fetch: asked.fetch },
    {
      ws: asked.workspace(),
      cycleId: asked.params['cycleId'],
      message,
      choice,
      history,
    },
  );
};
