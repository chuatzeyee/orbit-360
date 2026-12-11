import {
  DATA_REQUESTS_OPEN_MAX,
  DATA_REQUEST_DAYS,
  DATA_REQUEST_KINDS,
  DATA_REQUEST_NOTE_MAX,
  DATA_REQUEST_OUTCOMES,
  DATA_REQUEST_TEXT_MAX,
  OFFICER_EMAIL_MAX,
  OFFICER_NAME_MAX,
  OFFICER_PHONE_MAX,
  RETENTION_CHOICES,
  type CloseDataRequest,
  type DataProtection,
  type DataRequest,
  type DataRequestForAdmin,
  type DataRequestId,
  type IsoDateTime,
  type MakeDataRequest,
  type MyData,
  type PendingNotices,
  type SaveDataProtectionRequest,
} from '@orbit360/contract';
import { Refusal, invalid, notFound } from '../../answers';
import { read, write } from '../context';
import {
  daysAfter,
  keptOf,
  noticesSeenOf,
  purposeOf,
  requestsOf,
  type DataRequestRow,
} from '../logic/data-protection';
import { signedInOf, userOf } from '../logic/people';
import {
  aCount,
  aNameUpTo,
  anObjectOf,
  oneOfThese,
  optionally,
  readBody,
  textUpTo,
  type Check,
} from '../logic/request-body';
import type { ModuleRoutes } from '../registry';
import type { ReadState } from '../state';
import { siteSettingsOf } from './site-settings';

/**
 * Personal data in the test-only backend: the officer and the retention
 * period, a person's own data, and requests for access or a correction.
 */

const A_PERIOD: Check = (value, path, faults) => {
  if (!(RETENTION_CHOICES as readonly unknown[]).includes(value)) {
    faults.push({ path, message: 'Choose 6, 12, 24 or 36 months.' });
  }
};

function answerOf(state: ReadState): DataProtection {
  const kept = keptOf(state);
  return {
    officer: kept.officer,
    retentionMonths: kept.retentionMonths,
    agreement: null,
    needsAgreement: false,
    deletionHeld: false,
    operatorContact: null,
    editCounter: kept.editCounter,
  };
}

const requestOf = (row: DataRequestRow): DataRequest => ({
  id: row.id as DataRequestId,
  kind: row.kind,
  text: row.text,
  madeAt: row.madeAt,
  dueOn: daysAfter(row.madeAt, DATA_REQUEST_DAYS),
  status: row.status,
  outcomeNote: row.outcomeNote,
  closedAt: row.closedAt,
});

const newestFirst = (a: DataRequestRow, b: DataRequestRow): number =>
  b.madeAt.localeCompare(a.madeAt);

export const dataProtectionRoutes: ModuleRoutes = {
  'GET /data-protection': read(
    'SIGNED_IN',
    ({ state }): DataProtection => answerOf(state),
  ),

  'PUT /data-protection': write('SUPER_ADMIN', (context): DataProtection => {
    const request = readBody<SaveDataProtectionRequest>(context.body, {
      officer: anObjectOf({
        name: aNameUpTo(OFFICER_NAME_MAX),
        email: aNameUpTo(OFFICER_EMAIL_MAX),
        phone: optionally(textUpTo(OFFICER_PHONE_MAX)),
      }),
      retentionMonths: A_PERIOD,
      editCounter: aCount,
    });
    const kept = keptOf(context.state);
    if (request.editCounter !== kept.editCounter) {
      throw new Refusal('CONFLICT', 'This was changed since you opened it.', {
        reason: 'STALE',
        editCounter: kept.editCounter,
      });
    }
    if (!/^\S+@\S+\.\S+$/.test(request.officer.email.trim())) {
      throw invalid('officer.email', 'Enter an e-mail address.');
    }
    context.state.settings = {
      ...context.state.settings,
      dataProtection: {
        officer: {
          name: request.officer.name.trim(),
          email: request.officer.email.trim(),
          phone: request.officer.phone?.trim() || null,
        },
        retentionMonths: request.retentionMonths,
        editCounter: kept.editCounter + 1,
      },
    };
    return answerOf(context.state);
  }),

  // The test-only backend has no agreement to accept: nothing changes.
  'POST /data-protection/agreement': write(
    'SUPER_ADMIN',
    ({ state }): DataProtection => answerOf(state),
  ),

  'GET /data-protection/my-data': read('SIGNED_IN', ({ state, me, now }): MyData => {
    const mine = state.assignments.filter(
      (assignment) =>
        assignment.raterId === me.id && assignment.status === 'SUBMITTED',
    );
    const cycleOf = (id: string) => {
      const cycle = state.cycles.find((each) => each.id === id);
      return { id, name: cycle?.name ?? '', status: cycle?.status ?? null };
    };
    return {
      exportedAt: now.toISOString() as IsoDateTime,
      organisation: { name: siteSettingsOf(state, now).companyName },
      person: signedInOf(me),
      answers: mine.map((assignment) => ({
        assignmentId: assignment.id,
        cycle: cycleOf(assignment.cycleId),
        ratee: {
          id: assignment.rateeId,
          displayName: userOf(state, assignment.rateeId)?.displayName ?? '',
        },
        raterGroupType: assignment.raterGroupType,
        submittedAt: assignment.submittedAt,
        answers: state.responses
          .filter(({ assignmentId }) => assignmentId === assignment.id)
          .map(({ questionId, numericValue, textValue, selectedOptionIds }) => ({
            questionId,
            numericValue,
            textValue,
            selectedOptionIds,
          })),
      })),
      // A report is read on its own page; the file names the cycles that have one.
      reports: state.cycles
        .filter(
          (cycle) =>
            cycle.resultsReleased &&
            state.cycleRatees.some(
              (row) => row.cycleId === cycle.id && row.userId === me.id,
            ),
        )
        .map((cycle) => ({ cycle: { id: cycle.id, name: cycle.name } })),
      requests: requestsOf(state)
        .filter(({ userId }) => userId === me.id)
        .sort(newestFirst)
        .map(requestOf),
      uses: state.cycles
        .filter(
          (cycle) =>
            state.assignments.some(
              (each) =>
                each.cycleId === cycle.id &&
                (each.raterId === me.id || each.rateeId === me.id),
            ),
        )
        .map((cycle) => ({
          cycle: { id: cycle.id, name: cycle.name, status: cycle.status },
          purpose: purposeOf(cycle),
          noticeSeenAt:
            noticesSeenOf(state).find(
              (row) => row.cycleId === cycle.id && row.userId === me.id,
            )?.seenAt ?? null,
        })),
    };
  }),

  // The started cycles whose notice the caller has yet to see. A cycle nobody
  // gave a purpose has no notice here, as on its own route.
  'GET /data-protection/notices': read(
    'SIGNED_IN',
    ({ state, me }): PendingNotices => ({
      items: state.cycles
        .filter(
          (cycle) =>
            cycle.status !== 'DRAFT' &&
            purposeOf(cycle) !== null &&
            !noticesSeenOf(state).some(
              (row) => row.cycleId === cycle.id && row.userId === me.id,
            ),
        )
        .flatMap((cycle) => {
          const mine = state.assignments.filter(
            (each) =>
              each.cycleId === cycle.id &&
              (each.raterId === me.id || each.rateeId === me.id),
          );
          const asReviewee =
            mine.some(({ rateeId }) => rateeId === me.id) ||
            state.cycleRatees.some(
              (row) => row.cycleId === cycle.id && row.userId === me.id,
            );
          return mine.length > 0 || asReviewee
            ? [{ cycleId: cycle.id, cycleName: cycle.name, asReviewee }]
            : [];
        }),
    }),
  ),

  'GET /data-protection/my-requests': read(
    'SIGNED_IN',
    ({ state, me }): { readonly items: readonly DataRequest[] } => ({
      items: requestsOf(state)
        .filter(({ userId }) => userId === me.id)
        .sort(newestFirst)
        .map(requestOf),
    }),
  ),

  'POST /data-protection/requests': write('SIGNED_IN', (context): DataRequest => {
    const { state, me, now } = context;
    const request = readBody<MakeDataRequest>(context.body, {
      kind: oneOfThese(DATA_REQUEST_KINDS),
      text: aNameUpTo(DATA_REQUEST_TEXT_MAX),
    });
    const held = requestsOf(state);
    const open = held.filter(
      (row) => row.userId === me.id && row.status === 'OPEN',
    );
    if (open.length >= DATA_REQUESTS_OPEN_MAX) {
      throw new Refusal(
        'CONFLICT',
        'You have three requests open. Wait for an answer to one of them.',
        { limit: 'openDataRequests' },
      );
    }
    const row: DataRequestRow = {
      id: context.newId<DataRequestId>(),
      userId: me.id,
      kind: request.kind,
      text: request.text.trim(),
      madeAt: now.toISOString() as IsoDateTime,
      status: 'OPEN',
      outcomeNote: null,
      closedAt: null,
    };
    state.settings = { ...state.settings, dataRequests: [...held, row] };
    return requestOf(row);
  }),

  'GET /data-protection/requests': read(
    'HR_ADMIN',
    ({
      state,
      today,
    }): { readonly items: readonly DataRequestForAdmin[]; readonly total: number } => {
      const items = [...requestsOf(state)].sort(newestFirst).map((row) => {
        const request = requestOf(row);
        return {
          ...request,
          person: {
            id: row.userId,
            displayName: userOf(state, row.userId)?.displayName ?? '',
          },
          overdue: row.status === 'OPEN' && request.dueOn < today,
        };
      });
      return { items, total: items.length };
    },
  ),

  'POST /data-protection/requests/:requestId/close': write(
    'HR_ADMIN',
    (context): DataRequestForAdmin => {
      const { state, params, now } = context;
      const request = readBody<CloseDataRequest>(context.body, {
        outcome: oneOfThese(DATA_REQUEST_OUTCOMES),
        note: optionally(textUpTo(DATA_REQUEST_NOTE_MAX)),
      });
      const held = requestsOf(state);
      const row = held.find(({ id }) => id === params['requestId']);
      if (!row) {
        throw notFound();
      }
      if (row.status !== 'OPEN') {
        throw new Refusal('CONFLICT', 'This request has already been answered.');
      }
      const note = request.note?.trim() || null;
      if (request.outcome !== 'DONE' && note === null) {
        throw invalid('note', 'Say why, for the person who asked.');
      }
      const closed: DataRequestRow = {
        ...row,
        status: request.outcome,
        outcomeNote: note,
        closedAt: now.toISOString() as IsoDateTime,
      };
      state.settings = {
        ...state.settings,
        dataRequests: held.map((each) => (each.id === row.id ? closed : each)),
      };
      const answered = requestOf(closed);
      return {
        ...answered,
        person: {
          id: row.userId,
          displayName: userOf(state, row.userId)?.displayName ?? '',
        },
        overdue: false,
      };
    },
  ),
};
