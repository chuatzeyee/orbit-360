import type { AssignmentId, ReviewSessionDetail } from '@orbit360/contract';
import { comment } from '../form/answers';
import { allSaid, said } from '../testing/render';
import { CommentTabsComponent } from './comment-tabs.component';
import { fieldIdOf } from './review-session.state';
import {
  ANYTHING_ELSE,
  LIM,
  NURUL,
  ONE_THING,
  RAJESH,
  REPORTS_TO_RATER,
  TAN,
  aMember,
  aSession,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

function tabs(detail: ReviewSessionDetail = aSession(), question = ONE_THING) {
  const { store } = openStore(detail);
  const fixture = draw(CommentTabsComponent, { question });
  const host = fixture.nativeElement as HTMLElement;
  const buttons = () =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = () =>
    Array.from(host.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
  return {
    store,
    fixture,
    host,
    buttons,
    panels,
    shown: () => panels().filter((panel) => !panel.hidden),
    box: (assignmentId: AssignmentId) =>
      host.querySelector<HTMLTextAreaElement>(
        `[id="${fieldIdOf(assignmentId, question.id)}"] textarea`,
      ),
    type(assignmentId: AssignmentId, text: string) {
      const box = this.box(assignmentId);
      if (!box) {
        throw new Error('no comment box for that reviewee');
      }
      box.value = text;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    },
    select(index: number) {
      buttons()[index].click();
      fixture.detectChanges();
    },
  };
}

afterEach(() => document.body.replaceChildren());

describe('CommentTabsComponent: one comment box at a time, chosen by tab', () => {
  it('has a tab for each reviewee, named in full, saying whether anything is written', () => {
    const { buttons, host } = tabs(
      aSession([
        aMember(TAN, 1, 'Tan Wei Ling', {
          answers: [
            {
              questionId: ONE_THING.id,
              ...comment('Her design reviews are the ones I learn from.'),
            },
          ],
        }),
        aMember(RAJESH, 2, 'Rajesh Kumar'),
      ]),
    );

    expect(
      host.querySelector('[role="tablist"]')?.getAttribute('aria-label'),
    ).toBe(ONE_THING.text);
    expect(buttons().map(said)).toEqual([
      'Tan Wei Ling 9 words',
      'Rajesh Kumar Nothing yet',
    ]);
  });

  it('shows one box at a time, labelled with the selected reviewee’s name', () => {
    const drawn = tabs();

    expect(drawn.shown()).toHaveLength(1);
    expect(said(drawn.shown()[0].querySelector('label'))).toBe(
      'Your comment about Tan Wei Ling',
    );

    drawn.select(1);

    expect(drawn.shown()).toHaveLength(1);
    expect(said(drawn.shown()[0].querySelector('label'))).toBe(
      'Your comment about Rajesh Kumar',
    );
    expect(
      drawn.buttons().map((tab) => tab.getAttribute('aria-selected')),
    ).toEqual(['false', 'true', 'false', 'false']);
  });

  it('keeps what was typed for each reviewee when another tab is selected, and the count follows', () => {
    const drawn = tabs();

    drawn.type(TAN, 'Explains her reasoning.');
    drawn.select(1);
    drawn.type(RAJESH, 'Always on time');
    drawn.select(0);

    expect(drawn.box(TAN)?.value).toBe('Explains her reasoning.');
    expect(drawn.box(RAJESH)?.value).toBe('Always on time');
    expect(drawn.store.value(TAN, ONE_THING.id)).toEqual(
      comment('Explains her reasoning.'),
    );
    expect(drawn.store.value(RAJESH, ONE_THING.id)).toEqual(
      comment('Always on time'),
    );
    expect(drawn.store.value(NURUL, ONE_THING.id).textValue).toBeNull();
    expect(drawn.buttons().map(said).slice(0, 3)).toEqual([
      'Tan Wei Ling 3 words',
      'Rajesh Kumar 3 words',
      'Nurul Huda Nothing yet',
    ]);
  });

  it('the arrow keys move between the tabs, and the box is named by the reviewee and the question', () => {
    const drawn = tabs();
    const [first, second] = drawn.buttons();

    first.focus();
    first.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    drawn.fixture.detectChanges();

    expect(document.activeElement).toBe(second);
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(drawn.buttons().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(drawn.store.commentFor(ONE_THING.id)).toBe(RAJESH);
    expect(drawn.box(RAJESH)?.getAttribute('aria-label')).toBe(
      `Your comment about Rajesh Kumar: ${ONE_THING.text}`,
    );
  });

  it('says beside the box who will see the comment, with the cycle’s own minimum', () => {
    const peer = (minimum: number) =>
      tabs(
        aSession([
          aMember(TAN, 1, 'Tan Wei Ling', {
            anonymity: { isAnonymous: true, minimum },
          }),
          aMember(LIM, 2, 'Lim Jia Hui', REPORTS_TO_RATER),
        ]),
      );

    const three = peer(3);
    expect(said(three.shown()[0].querySelector('.who-sees .small'))).toBe(
      'Shown word for word in Tan Wei Ling’s report, without your name, once three or more peers have responded. Leave out anything that would identify you.',
    );
    three.select(1);
    expect(said(three.shown()[0].querySelector('.who-sees .small'))).toBe(
      'Shown word for word in Lim Jia Hui’s report with your name. A manager’s feedback is not anonymous.',
    );

    expect(
      said(peer(5).shown()[0].querySelector('.who-sees .small')),
    ).toContain('once five or more peers have responded');
  });

  it('follows the store when a link leads to another reviewee’s box', () => {
    const drawn = tabs();

    drawn.store.showAnswer(fieldIdOf(LIM, ONE_THING.id));
    drawn.fixture.detectChanges();

    expect(said(drawn.shown()[0].querySelector('label'))).toBe(
      'Your comment about Lim Jia Hui',
    );
  });

  it('marks a required comment the rater was told is missing, for that reviewee only', () => {
    const drawn = tabs();

    drawn.store.pressSubmitOne(TAN);
    drawn.fixture.detectChanges();

    expect(allSaid(drawn.host, '.field-error')).toEqual(['Answer needed']);
    expect(drawn.shown()[0].querySelector('.field-error')).not.toBeNull();
  });

  it('a submitted reviewee’s comment is read-only, and one never written says so', () => {
    const written = tabs(
      aSession([
        submitted(TAN, 1, 'Tan Wei Ling'),
        aMember(RAJESH, 2, 'Rajesh Kumar'),
      ]),
    );
    expect(written.box(TAN)?.readOnly).toBe(true);
    expect(written.box(TAN)?.value).toBe('Clear and kind.');
    expect(written.box(RAJESH)?.readOnly).toBe(false);

    const optional = tabs(
      aSession([
        submitted(TAN, 1, 'Tan Wei Ling'),
        aMember(RAJESH, 2, 'Rajesh Kumar'),
      ]),
      ANYTHING_ELSE,
    );
    expect(optional.box(TAN)).toBeNull();
    expect(said(optional.shown()[0])).toBe('No answer was given.');
  });
});
