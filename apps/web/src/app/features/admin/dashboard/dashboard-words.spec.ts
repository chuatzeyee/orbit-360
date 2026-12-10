import { readFileSync } from 'node:fs';
import { CHASE, HEADLINE, cycleCounts } from './dashboard-words';

const FOLDER = 'apps/web/src/app/features/admin';

/** A words file as written, without its comments: every word it can put on a page. */
function wordsOf(file: string): string {
  return readFileSync(`${FOLDER}/${file}`, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe.each(['dashboard/dashboard-words.ts', 'users/people-words.ts'])(
  'the words of %s',
  (file) => {
    it('name no reminder and no time of reminding: the product sends none', () => {
      expect(wordsOf(file)).not.toMatch(/reminder|reminded/i);
    });

    it('say reviewer and reviewee, never rater or ratee, but for the rater group', () => {
      expect(wordsOf(file).replace(/rater group/gi, '')).not.toMatch(
        /rater|ratee/i,
      );
    });

    it('say "Division" and "have not started", never "Department" or "have not opened"', () => {
      expect(wordsOf(file)).not.toMatch(/department|not opened/i);
    });
  },
);

describe('the words of the dashboard', () => {
  it('confirms the number copied and advises the Bcc line; for one address, in the singular', () => {
    expect(CHASE.copied(154)).toBe(
      '154 e-mail addresses copied. Paste them into Bcc.',
    );
    expect(CHASE.copied(1)).toBe(
      '1 e-mail address copied. Paste it into Bcc.',
    );
  });

  it('names the control by what it copies', () => {
    expect(CHASE.copy(154)).toBe('Copy 154 e-mail addresses');
    expect(CHASE.copy(1)).toBe('Copy 1 e-mail address');
    expect(CHASE.heading(154)).toBe('154 people still owe feedback');
    expect(CHASE.heading(1)).toBe('1 person still owes feedback');
  });

  it('claims no copy when the clipboard was refused', () => {
    expect(`${CHASE.notCopied.title} ${CHASE.notCopied.next}`).not.toMatch(
      /addresses copied/,
    );
    expect(CHASE.notCopied.title).toBe('The addresses could not be copied.');
  });

  it('states the responses that belong to deactivated people', () => {
    expect(CHASE.deactivated(3)).toBe(
      '3 outstanding responses cannot be submitted. Their reviewers are deactivated.',
    );
    expect(CHASE.deactivated(1)).toBe(
      '1 outstanding response cannot be submitted. Its reviewer is deactivated.',
    );
  });

  it('states how many cycles are in each state, leaving out a state with none', () => {
    expect(cycleCounts(2, 1, 3, 4).map((chip) => chip.label)).toEqual([
      '1 active',
      '2 drafts',
      '3 closed',
      '4 archived',
    ]);
    expect(cycleCounts(1, 0, 0, 0).map((chip) => chip.label)).toEqual([
      '1 draft',
    ]);
    expect(cycleCounts(0, 0, 0, 0)).toEqual([]);
  });

  it('writes one response in the singular', () => {
    expect(HEADLINE.allIn(1)).toBe('The one response is in.');
  });
});
