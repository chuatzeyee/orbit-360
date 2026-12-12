import { NoAnswer } from '../../../../core/api/api-failure';
import { VERSION, aRefusal } from '../cycle.testing';
import {
  type CycleFormValues,
  NEW_CYCLE,
  createRequestOf,
  problemsOf,
  refusedFields,
  usesAnonymousGroup,
} from './cycle-form.model';

const ENTERED: CycleFormValues = {
  name: '  2026 year-end review ',
  description: '',
  surveyVersionId: VERSION,
  startDate: '2026-12-01',
  endDate: '2026-12-18',
  raterGroups: ['DIRECT_REPORT', 'SELF', 'PEER', 'MANAGER'],
  minimum: '3',
  purpose: 'DEVELOPMENT',
  coach: false,
};

describe('the cycle form model', () => {
  it('starts with all four rater groups ticked and the minimum preset to 3', () => {
    expect(NEW_CYCLE.raterGroups).toEqual(['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT']);
    expect(NEW_CYCLE.minimum).toBe('3');
  });

  it('builds the request of the route from what was entered', () => {
    expect(createRequestOf(ENTERED)).toEqual({
      name: '2026 year-end review',
      surveyVersionId: VERSION,
      startDate: '2026-12-01',
      endDate: '2026-12-18',
      raterGroups: ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'],
      minimum: 3,
      purpose: 'DEVELOPMENT',
    });
  });

  it('asks for the coach only where it was ticked: a cycle without it sends nothing of it', () => {
    expect(createRequestOf(ENTERED)).not.toHaveProperty('coach');
    expect(createRequestOf({ ...ENTERED, coach: true })).toHaveProperty('coach', true);
  });

  it.each(['2026-12-18', '2027-01-01', '2028-02-29'])(
    'the date typed, %s, is the string sent',
    (endDate) => {
      expect(createRequestOf({ ...ENTERED, endDate })?.endDate).toBe(endDate);
    },
  );

  it('sends a description only where one was written, and a minimum only where an anonymous group is ticked', () => {
    const request = createRequestOf({
      ...ENTERED,
      description: ' For the whole of Engineering. ',
      raterGroups: ['SELF', 'MANAGER'],
      minimum: '5',
    });

    expect(request?.description).toBe('For the whole of Engineering.');
    expect(request).not.toHaveProperty('minimum');
    expect(createRequestOf(ENTERED)).not.toHaveProperty('description');
  });

  it('only peers and direct reports are anonymous, so only they call for the minimum', () => {
    expect(usesAnonymousGroup(['SELF', 'MANAGER'])).toBe(false);
    expect(usesAnonymousGroup(['SELF', 'PEER'])).toBe(true);
    expect(usesAnonymousGroup(['DIRECT_REPORT'])).toBe(true);
  });

  it('finds nothing wrong with a form that is filled in, and builds no request from one that is not', () => {
    expect(problemsOf(ENTERED)).toEqual({});
    expect(createRequestOf(NEW_CYCLE)).toBeNull();
    expect(problemsOf(NEW_CYCLE)).toEqual({
      name: 'Enter a name for the cycle.',
      surveyVersionId: 'Choose a survey version.',
      startDate: 'Enter a start date.',
      endDate: 'Enter an end date.',
      purpose: 'Choose a purpose.',
    });
  });

  it.each([
    ['2026-12-18', 'the same day'],
    ['2026-12-17', 'an earlier day'],
  ])('an end date of %s, %s as the start, is put beside the end date', (endDate) => {
    const problems = problemsOf({ ...ENTERED, startDate: '2026-12-18', endDate });

    expect(problems).toEqual({ endDate: 'Enter an end date after the start date.' });
  });

  it('a date that does not exist is not a date', () => {
    expect(problemsOf({ ...ENTERED, endDate: '2026-11-31' }).endDate).toBe(
      'Enter an end date.',
    );
  });

  it('a cycle with no rater group ticked is told that it needs one', () => {
    expect(problemsOf({ ...ENTERED, raterGroups: [] })).toEqual({
      raterGroups: 'Choose at least one rater group.',
    });
  });

  it.each(['2', '11', '3.5', '', 'three'])(
    'a minimum of "%s" is not a whole number from 3 to 10',
    (minimum) => {
      expect(problemsOf({ ...ENTERED, minimum })).toEqual({
        minimum: 'Enter a whole number from 3 to 10.',
      });
    },
  );

  it('a minimum is judged only while an anonymous group is ticked', () => {
    const identifiedOnly = { ...ENTERED, raterGroups: ['SELF'] as const, minimum: '' };

    expect(problemsOf(identifiedOnly)).toEqual({});
    expect(problemsOf({ ...ENTERED, minimum: '10' })).toEqual({});
  });

  it('holds the name and the description to the lengths the contract gives', () => {
    const problems = problemsOf({
      ...ENTERED,
      name: 'n'.repeat(501),
      description: 'd'.repeat(2001),
    });

    expect(problems).toEqual({
      name: 'Enter a name of up to 500 characters.',
      description: 'Enter a description of up to 2,000 characters.',
    });
  });

  it('puts each field the server refuses beside that field, in the server\'s sentence', () => {
    const refusal = aRefusal(
      'VALIDATION_FAILED',
      {
        fields: [
          { path: 'endDate', message: 'The end date must be later than the start date.' },
          { path: 'raterGroups.1', message: 'Each rater group may be named once.' },
          { path: 'somethingElse', message: 'Not a field of the form.' },
        ],
      },
      400,
    );

    expect(refusedFields(refusal)).toEqual({
      endDate: 'The end date must be later than the start date.',
      raterGroups: 'Each rater group may be named once.',
    });
  });

  it('puts a name that is taken beside the name, and a version that is not on offer beside the selector', () => {
    expect(refusedFields(aRefusal('CYCLE_NAME_TAKEN'))).toEqual({
      name: 'A cycle with this name already exists. Choose another name.',
    });
    expect(
      refusedFields(
        aRefusal('CYCLE_SURVEY_VERSION_NOT_AVAILABLE', { reason: 'SURVEY_ARCHIVED' }, 400),
      ),
    ).toEqual({
      surveyVersionId:
        'The survey of this version is archived. Choose another version.',
    });
  });

  it('gives no field for a failure that belongs to none', () => {
    expect(refusedFields(new NoAnswer())).toEqual({});
    expect(refusedFields(aRefusal('INTERNAL_ERROR', undefined, 500))).toEqual({});
  });
});
