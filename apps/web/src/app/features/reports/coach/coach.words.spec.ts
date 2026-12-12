import { COACH_CHOICES, COACH_REFUSAL_CODES } from '@orbit360/contract';
import { COACH_SETTINGS } from '../../data-protection/coach-settings.component';
import {
  CHOICE_LABEL,
  COACH,
  DISTRESS,
  GROUP_LABEL,
  PLAN_LINE,
  REFUSED,
  noticeSentences,
} from './coach.words';

const PROVIDER = {
  providerName: 'Groq',
  providerPlaces: 'the United States and other countries where Groq operates',
  retentionLine: 'Groq does not keep them',
};

const labels = [
  ...Object.values(COACH),
  ...Object.values(CHOICE_LABEL),
  ...Object.values(GROUP_LABEL),
  ...Object.values(REFUSED),
  ...Object.values(COACH_SETTINGS).filter((each) => typeof each === 'string'),
  COACH_SETTINGS.sent('Groq', 'the United States'),
  DISTRESS.title,
  DISTRESS.inOrganisation,
  ...DISTRESS.lines.map(({ name }) => name),
  PLAN_LINE,
];
const everything = [...labels, ...DISTRESS.text, ...noticeSentences(PROVIDER)];

describe('the words of the coach', () => {
  it('have no dash and no middle dot anywhere', () => {
    for (const text of everything) {
      expect(text).not.toMatch(/[–—·]/);
    }
  });

  it('end no label line with a full stop', () => {
    for (const label of labels) {
      expect(label).not.toMatch(/\.$/);
    }
  });

  it('have a label for every choice and a line for every refusal', () => {
    for (const choice of COACH_CHOICES) {
      expect(CHOICE_LABEL[choice]).toBeTruthy();
    }
    for (const code of COACH_REFUSAL_CODES) {
      expect(REFUSED[code]).toBeTruthy();
    }
  });

  it('the notice says it is an AI, what is sent, to whom and where, what is kept, and that it can be wrong', () => {
    const notice = noticeSentences(PROVIDER).join(' ');
    expect(notice).toContain('This is an AI, not a person.');
    expect(notice).toContain('Your name and your manager’s are taken out first. A name somebody typed inside a comment is sent as typed.');
    expect(notice).toContain('sent to Groq, which runs the model, in the United States and other countries where Groq operates.');
    expect(notice).toContain('Groq does not keep them.');
    expect(notice).toContain('It can be wrong');
    expect(notice).toContain('Do not type health or family details.');
    expect(notice).toContain('Orbit keeps no conversation');
  });

  it('the notice leaves out a retention line the operator has not confirmed', () => {
    expect(noticeSentences({ ...PROVIDER, retentionLine: '' })).toHaveLength(6);
  });

  it('the panel for distress gives the three numbers', () => {
    expect(DISTRESS.lines.map(({ number }) => number)).toEqual(['1767', '1771', '995']);
  });
});
