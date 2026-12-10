import {
  SURVEY_IMAGE_MAX_BYTES,
  SURVEY_IMAGES_PER_ITEM_MAX,
  type PlatformErrorCode,
  type SurveyImageRefusalReason,
  type SvyErrorCode,
  type UserId,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { formatDateTime } from '../../../../shared/ui';
import { SURVEY_STATUS } from './survey-labels';

// Stand-in: what each refusal says, chosen from its code and details and
// never from the server's sentence. It gives way to the message map.

/** What happened, then what to do. `field` names the field the message belongs beside. */
export interface SurveyMessage {
  readonly title: string;
  readonly next: string;
  readonly field?: 'title';
}

/** `PICTURE`: any change to a survey's pictures, which save through their own routes. */
export type SurveyAction = 'LIST' | 'LOAD' | 'SAVE' | 'PUBLISH' | 'START_DRAFT' | 'PICTURE';
type Words = (failure: ApiFailure, action: SurveyAction, reader: UserId | null) => SurveyMessage;

const NOT_DONE: Readonly<Record<SurveyAction, string>> = {
  LIST: 'the surveys could not be loaded',
  LOAD: 'this survey could not be loaded',
  SAVE: 'the draft was not saved',
  PUBLISH: 'the survey was not published',
  START_DRAFT: 'a new draft was not started',
  PICTURE: 'the picture was not saved',
};
const sentence = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}.`;
const say = (title: string, next = ''): SurveyMessage => ({ title, next });
const unexpected: Words = ({ requestId }, action) => {
  const reference = requestId ? ` If it keeps happening, quote this reference: ${requestId}.` : '';
  return say(sentence(NOT_DONE[action]), `Try again.${reference}`);
};

const changed: Words = (failure, action, reader) => {
  const details = failure.detailsFor('SURVEY_CHANGED');
  if (!details) return unexpected(failure, action, reader);
  const who = details.changedBy.id === reader ? 'You' : details.changedBy.displayName;
  const when = formatDateTime(details.changedAt);
  if (details.status === 'ARCHIVED') {
    return say(`${who} archived this survey on ${when}.`, 'Restore it before changing it.');
  }
  if (!details.hasDraft) {
    const version = `version ${details.latestVersionNumber}`;
    return say(`${who} published this survey as ${version} on ${when}.`, 'Open it again to see the published version.');
  }
  return action === 'START_DRAFT'
    ? say('A draft is already in progress.', 'Open the draft to carry on.')
    : say(`${who} changed this draft on ${when}.`, 'Your changes are still on this page, not saved.');
};
const MAX_MB = SURVEY_IMAGE_MAX_BYTES / (1024 * 1024);

/** Why a picture's file was refused, and what to do. */
const PICTURE_REFUSED: Readonly<Record<SurveyImageRefusalReason, SurveyMessage>> = {
  TYPE_NOT_ACCEPTED: say('This file is not a PNG, JPEG, GIF or WebP picture.', 'Choose a picture of one of those types.'),
  TOO_LARGE: say(`This picture is larger than ${MAX_MB} MB.`, `Choose a picture of ${MAX_MB} MB or less.`),
  NOT_READABLE: say('This picture could not be read.', 'Save it again from an image editor, then add it.'),
  TOO_MANY: say(`This item already has ${SURVEY_IMAGES_PER_ITEM_MAX} pictures.`, 'Remove one before adding another.'),
};

/** Every code of this feature and of the platform has its words: one left out fails the type-check. */
export const SURVEY_WORDS: { readonly [Code in SvyErrorCode | PlatformErrorCode]: Words } = {
  SURVEY_TITLE_TAKEN: () => ({
    ...say('Another survey already has this title.', 'Choose a different title.'),
    field: 'title',
  }),
  SURVEY_NO_DRAFT: (failure) =>
    failure.detailsFor('SURVEY_NO_DRAFT')?.status === 'ARCHIVED'
      ? say('This survey is archived.', 'Restore it before changing it.')
      : say('This survey is published and has no draft.', 'Start a new draft to change it.'),
  SURVEY_TRANSITION_NOT_ALLOWED: (failure) => {
    const details = failure.detailsFor('SURVEY_TRANSITION_NOT_ALLOWED');
    const state = details ? `now ${SURVEY_STATUS[details.status].word.toLowerCase()}` : 'in another state';
    return say(`This survey is ${state}.`, 'Open it again to see what you can do.');
  },
  SURVEY_NOT_COMPLETE: () =>
    say('The survey was not published. The draft is not complete.', 'Fix what is listed, then publish again.'),
  SURVEY_DRAFT_UNCHANGED: (failure) => {
    const version = failure.detailsFor('SURVEY_DRAFT_UNCHANGED')?.versionNumber;
    return say(`Nothing has changed since version ${version}.`, 'Change the draft, or discard it.');
  },
  SURVEY_CHANGED: changed,
  SURVEY_VERSION_UNREADABLE: ({ requestId }) =>
    say('This version cannot be shown.', `If you report it, quote this reference: ${requestId}.`),
  SURVEY_IMAGE_NOT_ACCEPTED: (failure) => {
    const reason = failure.detailsFor('SURVEY_IMAGE_NOT_ACCEPTED')?.reason;
    return reason ? PICTURE_REFUSED[reason] : say('This picture was not accepted.', 'Choose another file.');
  },
  SURVEY_IMAGE_ITEM_UNKNOWN: () =>
    say('This section or question is not saved in the survey.', 'Save the draft, then add the picture again.'),
  SURVEY_IMAGE_ORDER_OUT_OF_DATE: () =>
    say('Someone else changed these pictures.', 'The pictures have been loaded again. Make your change again.'),
  VALIDATION_FAILED: (_, action) =>
    action === 'PICTURE'
      ? say('The picture was not saved.', 'Check its alternative text and caption.')
      : say('The draft was not saved.', 'Fix the fields marked.'),
  NOT_FOUND: (_, action) => {
    if (action === 'PICTURE') return say('This picture no longer exists.', 'The pictures have been loaded again.');
    return say(action === 'LOAD' ? 'This survey no longer exists.' : `This survey no longer exists, so ${NOT_DONE[action]}.`);
  },
  PAYLOAD_TOO_LARGE: (_, action) =>
    action === 'PICTURE'
      ? PICTURE_REFUSED.TOO_LARGE
      : say('This survey is too large to save.', 'Shorten some text or remove questions.'),
  UNAUTHENTICATED: (_, action) =>
    say(`You have been signed out, so ${NOT_DONE[action]}.`, 'Sign in again to carry on.'),
  FORBIDDEN: () => say('This is not available to you.'),
  RATE_LIMITED: (failure) =>
    say('Too many requests.', `Try again in ${failure.detailsFor('RATE_LIMITED')?.retryAfterSeconds} seconds.`),
  MALFORMED_REQUEST: unexpected,
  REQUEST_HEADER_MISSING: unexpected,
  CONFLICT: unexpected,
  UNSUPPORTED_MEDIA_TYPE: unexpected,
  INTERNAL_ERROR: unexpected,
  SERVICE_UNAVAILABLE: unexpected,
};

/** The interface's own words for whatever a call of this feature failed with. */
export function messageFor(error: unknown, action: SurveyAction, reader: UserId | null): SurveyMessage {
  if (error instanceof NoAnswer) {
    return say(`Orbit 360 could not be reached, so ${NOT_DONE[action]}.`, 'Check your connection and try again.');
  }
  const failure = error instanceof ApiFailure ? error : new ApiFailure(0, 'INTERNAL_ERROR', '', undefined, null);
  const words: Words = (SURVEY_WORDS as Partial<Record<string, Words>>)[failure.code] ?? unexpected;
  return words(failure, action, reader);
}
