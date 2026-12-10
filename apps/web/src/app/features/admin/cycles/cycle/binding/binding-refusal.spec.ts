import type { QuestionId, SurveyVersionId } from '@orbit360/contract';
import { NoAnswer } from '../../../../../core/api/api-failure';
import { aRefusal } from '../../cycle.testing';
import { refusalOf } from './binding-refusal';

describe('refusalOf', () => {
  it('asks for confirmation with the questions the server listed', () => {
    const details = {
      checkedAgainstSurveyVersionId: 'sv-1' as SurveyVersionId,
      cycleSurveyVersionId: 'sv-2' as SurveyVersionId,
      changedQuestions: [
        { questionId: 'q-1' as QuestionId, title: 'Develops others' },
      ],
    };

    expect(
      refusalOf(aRefusal('REPORT_TEMPLATE_CONFIRMATION_NEEDED', details)),
    ).toEqual({ kind: 'CONFIRM', details });
  });

  it('lists every reason a version does not fit', () => {
    const problems = [
      { path: 'blocks.2', message: 'Question Q9 is not in this survey.' },
    ];

    expect(
      refusalOf(aRefusal('REPORT_TEMPLATE_DOES_NOT_FIT', { problems }, 422)),
    ).toEqual({ kind: 'DOES_NOT_FIT', problems });
  });

  it('(the freeze is lifted by an earlier decision; its code stays defined and still read) and a change made meanwhile leave the dialog for the page', () => {
    expect(refusalOf(aRefusal('CYCLE_REPORT_TEMPLATE_FROZEN')).kind).toBe(
      'FROZEN',
    );
    expect(refusalOf(aRefusal('CYCLE_REPORT_TEMPLATE_STALE')).kind).toBe(
      'STALE',
    );
  });

  it('says a version no longer offered, and a failure with its reference, in its own words', () => {
    expect(refusalOf(aRefusal('REPORT_TEMPLATE_NOT_ON_OFFER'))).toEqual({
      kind: 'SAID',
      notice: {
        title: 'This version is no longer offered.',
        next: 'Choose another version or template.',
        tone: 'failure',
      },
    });
    const failed = refusalOf(aRefusal('INTERNAL_ERROR', undefined, 500));
    expect(failed.kind === 'SAID' && failed.notice.next).toBe(
      'Try again. If it keeps happening, quote this reference: req-0001.',
    );
    const unreached = refusalOf(new NoAnswer());
    expect(unreached.kind === 'SAID' && unreached.notice.next).toBe(
      'Orbit 360 could not be reached. Check your connection and try again.',
    );
  });
});
