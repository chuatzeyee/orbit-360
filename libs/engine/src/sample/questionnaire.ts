import type {
  QuestionId,
  RatingQuestion,
  RatingScale,
  SectionId,
  SurveyDefinition,
  SurveyId,
  SurveyQuestion,
  SurveyVersionId,
  TextQuestion,
} from '@orbit360/contract';
import { sampleId } from './ids';

/**
 * The demonstration's questionnaire: twenty-one items in four sections,
 * written for this edition. Fourteen statements are rated on how often the
 * person does them, two questions are rated from 1 to 10, and five ask for a
 * comment. Each rated statement has a second wording for the person
 * answering about themselves.
 */

export const SAMPLE_SURVEY_ID = sampleId<SurveyId>('survey', 1);
export const SAMPLE_SURVEY_VERSION_ID = sampleId<SurveyVersionId>(
  'surveyVersion',
  1,
);

/** How often: the scale of the fourteen statements, and so the main scale. */
const HOW_OFTEN: RatingScale = {
  min: 1,
  max: 5,
  step: 1,
  minLabel: 'Never',
  maxLabel: 'Always',
};

/** Out of ten: the scale of the two overall questions. */
const OUT_OF_TEN: RatingScale = {
  min: 1,
  max: 10,
  step: 1,
  minLabel: 'Not at all',
  maxLabel: 'Completely',
};

let next = 0;
const nextQuestionId = (): QuestionId =>
  sampleId<QuestionId>('question', (next += 1));

function statement(
  category: string,
  title: string,
  text: string,
  selfText: string,
): RatingQuestion {
  return {
    id: nextQuestionId(),
    type: 'RATING',
    title,
    text,
    selfText,
    category,
    isRequired: true,
    scale: HOW_OFTEN,
    ratingDisplay: 'NUMERIC',
  };
}

function outOfTen(
  title: string,
  text: string,
  selfText: string,
): RatingQuestion {
  return {
    id: nextQuestionId(),
    type: 'RATING',
    title,
    text,
    selfText,
    category: 'Overall',
    isRequired: true,
    scale: OUT_OF_TEN,
    ratingDisplay: 'SLIDER',
  };
}

function comment(
  category: string,
  title: string,
  text: string,
  selfText: string,
): TextQuestion {
  return {
    id: nextQuestionId(),
    type: 'TEXT',
    title,
    text,
    selfText,
    category,
    isRequired: false,
  };
}

const section = (
  n: number,
  name: string,
  description: string,
  questions: readonly SurveyQuestion[],
): SurveyDefinition['sections'][number] => ({
  id: sampleId<SectionId>('section', n),
  name,
  description,
  questions,
});

const COMMUNICATION = 'Communication';
const TOGETHER = 'Working with others';
const DELIVERY = 'Getting things done';
const GROWTH = 'Growth';

export const SAMPLE_QUESTIONNAIRE: SurveyDefinition = {
  title: 'Working together',
  description:
    'A short general questionnaire about everyday working habits. It takes about ten minutes.',
  displayMode: 'SEQUENTIAL',
  sections: [
    section(
      1,
      COMMUNICATION,
      'How this person shares and takes in information.',
      [
        statement(
          COMMUNICATION,
          'Explains things clearly',
          'Explains ideas and decisions in a way that is easy to follow.',
          'I explain ideas and decisions in a way that is easy to follow.',
        ),
        statement(
          COMMUNICATION,
          'Listens before responding',
          'Lets others finish, and checks what they meant before replying.',
          'I let others finish, and check what they meant before replying.',
        ),
        statement(
          COMMUNICATION,
          'Keeps people informed',
          'Tells the people affected when plans, priorities or dates change.',
          'I tell the people affected when plans, priorities or dates change.',
        ),
        statement(
          COMMUNICATION,
          'Writes usefully',
          'Writes messages and documents that are short, complete and easy to act on.',
          'I write messages and documents that are short, complete and easy to act on.',
        ),
        comment(
          COMMUNICATION,
          'Communication, in your words',
          'Describe a time this person communicated especially well, or a time it could have gone better.',
          'Describe a time you communicated especially well, or a time it could have gone better.',
        ),
      ],
    ),
    section(2, TOGETHER, 'How this person is to work alongside.', [
      statement(
        TOGETHER,
        'Is easy to work with',
        'Is approachable, and treats colleagues with respect whatever their role.',
        'I am approachable, and treat colleagues with respect whatever their role.',
      ),
      statement(
        TOGETHER,
        'Shares what they know',
        'Passes on knowledge and context without having to be asked twice.',
        'I pass on knowledge and context without having to be asked twice.',
      ),
      statement(
        TOGETHER,
        'Asks for other views',
        'Seeks out opinions that differ from their own before deciding.',
        'I seek out opinions that differ from my own before deciding.',
      ),
      statement(
        TOGETHER,
        'Handles disagreement well',
        'Raises disagreement openly and works towards a decision everyone can act on.',
        'I raise disagreement openly and work towards a decision everyone can act on.',
      ),
      comment(
        TOGETHER,
        'Working with others, in your words',
        'What is it like to work with this person day to day?',
        'What do you think it is like to work with you day to day?',
      ),
    ]),
    section(
      3,
      DELIVERY,
      'How this person plans, finishes and looks after work.',
      [
        statement(
          DELIVERY,
          'Does what they say they will',
          'Finishes what they commit to, or says early when they cannot.',
          'I finish what I commit to, or say early when I cannot.',
        ),
        statement(
          DELIVERY,
          'Sets sensible priorities',
          'Spends their time on the work that matters most to the team.',
          'I spend my time on the work that matters most to the team.',
        ),
        statement(
          DELIVERY,
          'Pays attention to quality',
          'Checks their own work and fixes problems before others find them.',
          'I check my own work and fix problems before others find them.',
        ),
        statement(
          DELIVERY,
          'Copes with change',
          'Stays steady and useful when plans change or something goes wrong.',
          'I stay steady and useful when plans change or something goes wrong.',
        ),
        comment(
          DELIVERY,
          'Getting things done, in your words',
          'What helps this person do their best work, and what gets in the way?',
          'What helps you do your best work, and what gets in the way?',
        ),
      ],
    ),
    section(
      4,
      'Growth and overall',
      'How this person learns, and your view as a whole.',
      [
        statement(
          GROWTH,
          'Asks for feedback',
          'Asks how they could do better, and acts on what they hear.',
          'I ask how I could do better, and act on what I hear.',
        ),
        statement(
          GROWTH,
          'Helps others grow',
          'Makes time to coach, review and encourage colleagues.',
          'I make time to coach, review and encourage colleagues.',
        ),
        outOfTen(
          'Overall effectiveness',
          'Overall, how effective is this person in their role?',
          'Overall, how effective are you in your role?',
        ),
        outOfTen(
          'Would work with again',
          'How glad would you be to work with this person on your next piece of work?',
          'How glad do you think colleagues would be to work with you on their next piece of work?',
        ),
        comment(
          GROWTH,
          'Keep doing',
          'What should this person keep doing?',
          'What should you keep doing?',
        ),
        comment(
          GROWTH,
          'Do differently',
          'What is one thing this person could do differently?',
          'What is one thing you could do differently?',
        ),
      ],
    ),
  ],
};

/** Every question of the questionnaire, in its order. */
export const SAMPLE_QUESTIONS: readonly SurveyQuestion[] =
  SAMPLE_QUESTIONNAIRE.sections.flatMap((each) => each.questions);
