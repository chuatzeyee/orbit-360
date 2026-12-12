// The demonstration's sample data: an invented organisation, a questionnaire
// written for this edition, and three cycles whose answers are drawn by a
// repeatable generator. Nothing here describes a real person or organisation.
export { sampleId, type SampleKind } from './ids';
export {
  SAMPLE_EMAIL_DOMAIN,
  SAMPLE_ORG_LEVELS,
  SAMPLE_ORG_UNITS,
  SAMPLE_PEOPLE,
  SAMPLE_PERSON_KEYS,
  type SampleOrgLevelKey,
  type SampleOrgUnit,
  type SampleOrgUnitKey,
  type SamplePerson,
  type SamplePersonKey,
} from './organisation';
export {
  SAMPLE_QUESTIONNAIRE,
  SAMPLE_QUESTIONS,
  SAMPLE_SURVEY_ID,
  SAMPLE_SURVEY_VERSION_ID,
} from './questionnaire';
export { SAMPLE_COMMENTS } from './comments';
export { sampleAnswers, type Answering, type SampleAnswer } from './answers';
export {
  SAMPLE_CYCLES,
  SAMPLE_MINIMUM,
  type SampleAssignment,
  type SampleCycle,
} from './cycles';
