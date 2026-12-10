import { ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { type FormMode, mayPass, modeAfter, modeOf } from './form-mode';

function refused(code: ErrorCode): ApiFailure {
  // The message is deliberately the same for every code: nothing may be chosen by it.
  return new ApiFailure(
    ERROR_STATUS[code],
    code,
    'A sentence.',
    undefined,
    'req-1',
  );
}

describe('form-mode: from a refusal’s code to what the page does', () => {
  const OPENING: readonly (readonly [ErrorCode, FormMode])[] = [
    ['NOT_FOUND', 'NOT_FOUND'],
    ['VALIDATION_FAILED', 'NOT_FOUND'],
    ['ASSIGNMENT_CYCLE_CLOSED', 'CYCLE_CLOSED'],
    ['SURVEY_VERSION_UNREADABLE', 'CANNOT_BE_SHOWN'],
    ['INTERNAL_ERROR', 'FAILED_TO_LOAD'],
    ['SERVICE_UNAVAILABLE', 'FAILED_TO_LOAD'],
    ['RATE_LIMITED', 'FAILED_TO_LOAD'],
  ];

  it.each(OPENING)('on opening, %s leads to %s', (code, mode) => {
    expect(modeAfter(refused(code), 'OPENING')).toBe(mode);
  });

  it('on opening, no answer at all is a failed load', () => {
    expect(modeAfter(new NoAnswer(), 'OPENING')).toBe('FAILED_TO_LOAD');
  });

  it('a form can be filled in while its cycle is active and it is not submitted; otherwise it is read', () => {
    expect(modeOf('PENDING', 'ACTIVE')).toBe('EDITABLE');
    expect(modeOf('IN_PROGRESS', 'ACTIVE')).toBe('EDITABLE');
    expect(modeOf('SUBMITTED', 'ACTIVE')).toBe('READ_ONLY');
    expect(modeOf('SUBMITTED', 'CLOSED')).toBe('READ_ONLY');
    expect(modeOf('SUBMITTED', 'ARCHIVED')).toBe('READ_ONLY');
  });

  const EDITING: readonly (readonly [ErrorCode, FormMode | null])[] = [
    ['ASSIGNMENT_CYCLE_CLOSED', 'CLOSED_WHILE_EDITING'],
    ['ASSIGNMENT_ALREADY_SUBMITTED', 'READ_ONLY'],
    ['NOT_FOUND', 'NOT_FOUND'],
    ['ASSIGNMENT_OUT_OF_DATE', null],
    ['INTERNAL_ERROR', null],
  ];

  it.each(EDITING)(
    'while editing, %s leads to %s',
    (code, mode) => {
      expect(modeAfter(refused(code), 'EDITING')).toBe(mode);
    },
  );

  it('only no answer, an unexpected failure, an unavailable service and too many requests may pass', () => {
    expect(mayPass(new NoAnswer())).toBe(true);
    expect(mayPass(refused('INTERNAL_ERROR'))).toBe(true);
    expect(mayPass(refused('SERVICE_UNAVAILABLE'))).toBe(true);
    expect(mayPass(refused('RATE_LIMITED'))).toBe(true);
    expect(mayPass(refused('ASSIGNMENT_CYCLE_CLOSED'))).toBe(false);
    expect(mayPass(refused('ASSIGNMENT_OUT_OF_DATE'))).toBe(false);
    expect(mayPass(refused('VALIDATION_FAILED'))).toBe(false);
  });
});
