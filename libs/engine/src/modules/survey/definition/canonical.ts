import { sha256Hex } from '../../../crypto/sha256';
import type {
  SurveyDefinition,
  SurveyQuestion,
  SurveySection,
} from '@orbit360/contract';

/**
 * The canonical form of a survey definition: the one serialisation its
 * checksum is taken over, and the string stored as a version's frozen
 * document.
 *
 * THIS IS THE DEFINITION OF EVERY STORED CHECKSUM. A change to what it writes
 * makes every published version unreadable at once, and canonical.spec.ts
 * holds one fixed definition to one written-out digest for that reason.
 *
 * Every key is named here, in the order of the contract's type, so the form
 * does not depend on the order of the keys it is given, and nothing the type
 * does not have is written. Lists keep their order. An empty value is `null`.
 * Text is written as stored: no change of case, no Unicode normalisation and
 * no escaping beyond what JSON requires. There is no white space.
 */
export function canonicalOf(definition: SurveyDefinition): string {
  return JSON.stringify({
    title: definition.title,
    description: definition.description,
    displayMode: definition.displayMode,
    sections: definition.sections.map(sectionOf),
  });
}

/** SHA-256 of the canonical form as UTF-8, in 64 lower-case hexadecimal characters. */
export function checksumOf(definition: SurveyDefinition): string {
  return sha256Hex(canonicalOf(definition));
}

function sectionOf(section: SurveySection) {
  return {
    id: section.id,
    name: section.name,
    description: section.description,
    questions: section.questions.map(questionOf),
  };
}

function questionOf(question: SurveyQuestion) {
  const common = {
    id: question.id,
    type: question.type,
    title: question.title,
    text: question.text,
    selfText: question.selfText,
    category: question.category,
    isRequired: question.isRequired,
  };
  switch (question.type) {
    case 'RATING':
      return {
        ...common,
        scale: {
          min: question.scale.min,
          max: question.scale.max,
          step: question.scale.step,
          minLabel: question.scale.minLabel,
          maxLabel: question.scale.maxLabel,
        },
        ratingDisplay: question.ratingDisplay,
      };
    case 'MCQ':
      return {
        ...common,
        allowsMultiple: question.allowsMultiple,
        options: question.options.map(({ id, text }) => ({ id, text })),
      };
    case 'TEXT':
      return common;
  }
}
