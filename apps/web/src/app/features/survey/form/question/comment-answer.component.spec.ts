import { MAX_COMMENT_LENGTH } from '@orbit360/contract';
import { TEXT } from '../../testing/version.fixture';
import { found, render, said } from '../../testing/render';
import { NO_ANSWER, type AnswerValue, comment } from '../answers';
import { TestBed } from '@angular/core/testing';
import {
  COMMENT_CHECK_WAIT_MS,
  CommentAnswerComponent,
} from './comment-answer.component';
import { CommentCheckContext } from './comment-check-context';

const MIXED = '做得很好。நன்றி, très bien.\nSecond line with <b>bold</b>.';

function draw(extra: Readonly<Record<string, unknown>> = {}) {
  const fixture = render(CommentAnswerComponent, {
    label: TEXT.text,
    ...extra,
  });
  const root = fixture.nativeElement as HTMLElement;
  const box = found<HTMLTextAreaElement>(root, 'textarea');
  return {
    fixture,
    root,
    box,
    /** The rater types, or the browser has pasted: the box holds this and says so. */
    type: (text: string) => {
      box.value = text;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    },
    /** The rater pastes over the selection; the browser then changes the box. */
    paste: (text: string, result: string) => {
      const event = new Event('paste');
      Object.defineProperty(event, 'clipboardData', {
        value: { getData: () => text },
      });
      box.dispatchEvent(event);
      box.value = result;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    },
    held: (): AnswerValue => fixture.componentInstance.value(),
  };
}

describe('CommentAnswerComponent', () => {
  it('a comment in several scripts, with a line break and markup, is held exactly as entered', () => {
    const { type, held } = draw();

    type(MIXED);

    expect(held()).toEqual(comment(MIXED));
  });

  it('a stored comment is shown again as text, with nothing in it interpreted', () => {
    const { root, box } = draw({ value: comment(MIXED) });

    expect(box.value).toBe(MIXED);
    expect(root.querySelector('b')).toBeNull();
  });

  it('an emptied box holds no answer', () => {
    const { type, held } = draw({ value: comment('Something') });

    type('');

    expect(held()).toBe(NO_ANSWER);
  });

  it('the box holds no more than the limit and says that it has been reached', () => {
    const { root, box, type, held } = draw();
    expect(box.getAttribute('maxlength')).toBe(String(MAX_COMMENT_LENGTH));

    type('x'.repeat(MAX_COMMENT_LENGTH));

    expect(held().textValue).toHaveLength(MAX_COMMENT_LENGTH);
    const hint = found(root, '.field-hint');
    expect(said(hint)).toBe(
      'Limit of 5,000 characters reached.',
    );
    // The line is read with the box.
    expect(box.getAttribute('aria-describedby')).toContain(hint.id);
  });

  it('says nothing of a limit before it is reached', () => {
    const { root, type } = draw();

    type('x'.repeat(MAX_COMMENT_LENGTH - 1));

    expect(root.querySelector('.field-hint')).toBeNull();
  });

  it('a longer paste is cut to the limit, and the box says that the rest was not kept', () => {
    const { root, paste, held } = draw();
    const pasted = 'y'.repeat(MAX_COMMENT_LENGTH + 250);

    // The browser's own control keeps the first 5,000.
    paste(pasted, pasted.slice(0, MAX_COMMENT_LENGTH));

    expect(held().textValue).toHaveLength(MAX_COMMENT_LENGTH);
    expect(said(found(root, '.field-hint'))).toBe(
      'Only the first 5,000 characters were kept.',
    );
  });

  it('text that arrives longer than the limit is cut by the box itself', () => {
    const { box, type, held } = draw();

    type('z'.repeat(MAX_COMMENT_LENGTH + 1));

    expect(box.value).toHaveLength(MAX_COMMENT_LENGTH);
    expect(held().textValue).toHaveLength(MAX_COMMENT_LENGTH);
  });

  it('the limit is counted in UTF-16 code units, and a character of two units is never cut in half', () => {
    const { type, held } = draw();
    const outsideTheBasicPlane = '𠮷';

    type('a' + outsideTheBasicPlane.repeat(MAX_COMMENT_LENGTH / 2));

    const kept = held().textValue ?? '';
    expect(kept).toHaveLength(MAX_COMMENT_LENGTH - 1);
    expect(kept.endsWith(outsideTheBasicPlane)).toBe(true);
  });

  it('counts the words beneath the box', () => {
    const { root } = draw({ value: comment('Clear, kind and quick.') });

    expect(said(found(root, '.field-count'))).toBe('4 words');
  });

  it('says beside the box who will see the comment', () => {
    const sentence =
      'Shown word for word in Aisha Redfern’s report, without your name, once three or more peers have responded.';
    const { root } = draw({ whoSees: sentence });

    expect(said(found(root, '.who-sees-title'))).toBe('Who will see this');
    expect(said(found(root, '.who-sees .small'))).toBe(sentence);
  });

  it('the box is named by the question’s wording', () => {
    const { box } = draw();

    expect(box.getAttribute('aria-label')).toBe(`Your comment: ${TEXT.text}`);
  });

  it('the message that an answer is needed is read with the box', () => {
    const { root, box } = draw({ error: 'Answer needed' });

    const error = found(root, '.field-error');
    expect(said(error)).toBe('Answer needed');
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(box.getAttribute('aria-describedby')).toContain(error.id);
  });

  it('read-only, the comment is shown and cannot be changed', () => {
    const { box } = draw({ value: comment('As submitted.'), readonly: true });

    expect(box.readOnly).toBe(true);
    expect(box.value).toBe('As submitted.');
  });
});

describe('CommentAnswerComponent: the check of the wording', () => {
  const facts = {
    revieweeNames: ['Aisha Redfern'],
    anonymous: true,
    questionnaireWords: [],
  };

  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(CommentCheckContext).held.set(null);
  });

  it('says nothing while the writer types, at most two label lines after a pause, and never stops the answer', () => {
    vi.useFakeTimers();
    const { fixture, root, type } = draw();
    TestBed.inject(CommentCheckContext).held.set(facts);
    const notes = () =>
      Array.from(root.querySelectorAll('[data-testid="comment-notes"] li'), said);
    const answers: AnswerValue[] = [];
    fixture.componentInstance.value.subscribe((value) => answers.push(value));

    type('Bad.');
    expect(notes()).toEqual([]);
    expect(answers.at(-1)).toEqual(comment('Bad.'));

    vi.advanceTimersByTime(COMMENT_CHECK_WAIT_MS);
    fixture.detectChanges();
    expect(notes().length).toBeGreaterThan(0);
    expect(notes().length).toBeLessThanOrEqual(2);
    for (const note of notes()) {
      expect(note).not.toMatch(/\.$/);
      expect(note).not.toContain('Bad');
    }
    expect(
      root.querySelector('[data-testid="comment-notes"]')?.getAttribute('aria-live'),
    ).toBe('polite');
  });

  it('takes a note away as soon as the writer types again: none is shown for words that have changed', () => {
    vi.useFakeTimers();
    const { fixture, root, type } = draw();
    TestBed.inject(CommentCheckContext).held.set(facts);
    const notes = () =>
      Array.from(root.querySelectorAll('[data-testid="comment-notes"] li'), said);

    type('Bad.');
    vi.advanceTimersByTime(COMMENT_CHECK_WAIT_MS);
    fixture.detectChanges();
    expect(notes().length).toBeGreaterThan(0);

    type('Bad at giving notice before a deadline moves, which cost the team a day in the release week.');
    fixture.detectChanges();
    expect(notes()).toEqual([]);
  });

  it('checks nothing where no form has given its facts', () => {
    vi.useFakeTimers();
    const { fixture, root, type } = draw();

    type('Bad.');
    vi.advanceTimersByTime(COMMENT_CHECK_WAIT_MS);
    fixture.detectChanges();

    expect(root.querySelectorAll('[data-testid="comment-notes"] li')).toHaveLength(0);
  });
});
