import type { SurveyQuestion } from '@orbit360/contract';
import { rating } from '../form/answers';
import { allSaid, said } from '../testing/render';
import { AnswerGridComponent } from './answer-grid.component';
import { fieldIdOf } from './review-session.state';
import {
  LIKELY,
  LISE,
  NURUL,
  OPTION,
  PATTERN,
  RAJESH,
  SARAH,
  SECTION_B,
  STATEMENTS,
  STRENGTHS,
  TAN,
  aMember,
  aSession,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

const LISTENS = STATEMENTS[3];

function grid(question: SurveyQuestion, detail = aSession()) {
  const { store, api } = openStore(detail);
  const fixture = draw(AnswerGridComponent, { question });
  const host = fixture.nativeElement as HTMLElement;
  return {
    store,
    api,
    fixture,
    host,
    cells: () =>
      Array.from(host.querySelectorAll<HTMLElement>('app-answer-cell')),
    groups: () =>
      Array.from(host.querySelectorAll<HTMLElement>('[role="radiogroup"]')),
    captions: () => allSaid(host, '.rating .cap'),
  };
}

afterEach(() => document.body.replaceChildren());

describe('AnswerGridComponent: one answer cell for each reviewee', () => {
  it('a rating question has four groups, each named by the reviewee’s full name and the question', () => {
    const { groups } = grid(LISTENS);

    expect(groups().map((group) => group.getAttribute('aria-label'))).toEqual([
      'Tansy Wynn Lowe: Listens to other views before settling on an approach.',
      'Rajesh Keswick: Listens to other views before settling on an approach.',
      'Nurul Hartley: Listens to other views before settling on an approach.',
      'Lise Jo Hurst: Listens to other views before settling on an approach.',
    ]);
  });

  it('a choice for one reviewee changes only hers: her caption gives her name and the value, the others read "Not rated yet"', () => {
    const { store, fixture, groups, captions } = grid(LISTENS);

    groups()[0].querySelectorAll<HTMLInputElement>('input')[3].click();
    fixture.detectChanges();

    expect(store.value(TAN, LISTENS.id)).toEqual(rating(4));
    expect(captions()).toEqual([
      'Tansy Wynn Lowe: 4 of 5',
      'Rajesh Keswick: Not rated yet',
      'Nurul Hartley: Not rated yet',
      'Lise Jo Hurst: Not rated yet',
    ]);
    for (const other of [RAJESH, NURUL, LISE]) {
      expect(store.value(other, LISTENS.id).numericValue).toBeNull();
    }
  });

  it('the cells follow the positions in the document, and each takes the colour of its position', () => {
    const five = aSession([
      aMember(TAN, 1, 'Tansy Wynn Lowe'),
      aMember(RAJESH, 2, 'Rajesh Keswick'),
      aMember(NURUL, 3, 'Nurul Hartley'),
      aMember(LISE, 4, 'Lise Jo Hurst'),
      aMember(SARAH, 5, 'Sarah Penrose'),
    ]);
    const { cells } = grid(LISTENS, five);

    expect(cells().map((cell) => cell.getAttribute('data-who'))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    expect(
      cells().map((cell) => said(cell.querySelector('.cell-id span'))),
    ).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
      'Sarah Penrose',
    ]);

    const two = grid(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    expect(two.cells()).toHaveLength(2);
  });

  it('words every question as for a rater who is not the reviewee, never in the self-assessment wording', () => {
    const { groups, host } = grid(LISTENS);

    expect(LISTENS.selfText).toBeTruthy();
    expect(host.textContent).not.toContain(LISTENS.selfText);
    expect(
      groups().every(
        (group) => !group.getAttribute('aria-label')?.includes('About me'),
      ),
    ).toBe(true);
  });

  it('two reviewees with the same initials are told apart by name in every cell', () => {
    const { cells, captions } = grid(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Tess Wyatt Hale'),
      ]),
    );

    expect(cells().map((cell) => said(cell.querySelector('.cell-id')))).toEqual(
      ['TW Tansy Wynn Lowe', 'TW Tess Wyatt Hale'],
    );
    expect(captions()).toEqual([
      'Tansy Wynn Lowe: Not rated yet',
      'Tess Wyatt Hale: Not rated yet',
    ]);
  });

  it('draws a 1 to 10 scale on the question’s own range', () => {
    const { host } = grid(LIKELY);

    expect(host.querySelectorAll('app-scale')).toHaveLength(4);
    expect(host.querySelectorAll('app-scale input')).toHaveLength(40);
  });

  it('gives each rating the identifier a link of the list of missing answers leads to', () => {
    const { host } = grid(LISTENS);

    expect(
      host
        .querySelector(`[id="${fieldIdOf(NURUL, LISTENS.id)}"]`)
        ?.getAttribute('type'),
    ).toBe('radio');
  });

  it('marks the cells the rater has been told are missing, and no other', () => {
    const { store, fixture, captions } = grid(
      LISTENS,
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', {
          answers: [{ questionId: LISTENS.id, ...rating(4) }],
        }),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    expect(captions()[1]).toBe('Rajesh Keswick: Not rated yet');

    store.goTo(SECTION_B);
    fixture.detectChanges();

    expect(captions()).toEqual([
      'Tansy Wynn Lowe: 4 of 5',
      'Rajesh Keswick: Answer needed',
    ]);
  });

  it('a submitted reviewee’s cell is read-only where it was, and the others can be changed', () => {
    const { groups } = grid(
      LISTENS,
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    const disabled = (group: HTMLElement) =>
      Array.from(group.querySelectorAll<HTMLInputElement>('input')).every(
        (input) => input.disabled,
      );

    expect(disabled(groups()[0])).toBe(true);
    expect(
      groups()[0].querySelector<HTMLInputElement>('input:checked')?.value,
    ).toBe('4');
    expect(disabled(groups()[1])).toBe(false);
  });
});

describe('AnswerGridComponent: multiple-choice questions', () => {
  function choices(question: SurveyQuestion) {
    const drawn = grid(question);
    const sets = () =>
      Array.from(drawn.host.querySelectorAll<HTMLFieldSetElement>('fieldset'));
    return {
      ...drawn,
      sets,
      inputs: (set: number) =>
        Array.from(sets()[set].querySelectorAll('input')),
    };
  }

  it('each reviewee has their own set of options, named by their full name and the question', () => {
    const { sets, cells } = choices(PATTERN);

    expect(sets().map((set) => said(set.querySelector('legend')))).toEqual([
      'Tansy Wynn Lowe: How have you mostly worked with this person?',
      'Rajesh Keswick: How have you mostly worked with this person?',
      'Nurul Hartley: How have you mostly worked with this person?',
      'Lise Jo Hurst: How have you mostly worked with this person?',
    ]);
    expect(
      cells().map((cell) => said(cell.querySelector('.cell-said'))),
    ).toEqual(Array(4).fill('Nothing chosen yet'));
  });

  it('a choice in one cell changes none of the others, and every group has a name of its own', () => {
    const one = choices(PATTERN);

    one.inputs(1)[2].click();
    one.fixture.detectChanges();

    expect(one.store.value(RAJESH, PATTERN.id).selectedOptionIds).toEqual([
      OPTION.MEETINGS,
    ]);
    for (const other of [TAN, NURUL, LISE]) {
      expect(one.store.value(other, PATTERN.id).selectedOptionIds).toBeNull();
    }
    const names = one.sets().map((set) => set.querySelector('input')?.name);
    expect(new Set(names).size).toBe(4);
    expect(said(one.cells()[1].querySelector('.cell-said'))).toBe('');
  });

  it('where several options are allowed, any number may be chosen for one reviewee', () => {
    const several = choices(STRENGTHS);

    several.inputs(3)[0].click();
    several.inputs(3)[1].click();
    several.fixture.detectChanges();

    expect(several.inputs(3)[0].type).toBe('checkbox');
    expect(several.store.value(LISE, STRENGTHS.id).selectedOptionIds).toEqual([
      OPTION.CLEAR,
      OPTION.PLANS,
    ]);
    expect(several.store.value(TAN, STRENGTHS.id).selectedOptionIds).toBeNull();
  });

  it('says that an answer is needed for a required choice the rater was told is missing', () => {
    const { store, fixture, cells } = choices(PATTERN);

    store.pressSubmitOne(NURUL);
    fixture.detectChanges();

    expect(said(cells()[2].querySelector('.field-error'))).toBe(
      'Answer needed',
    );
    expect(cells()[0].querySelector('.field-error')).toBeNull();
  });
});

describe('AnswerGridComponent: a question this build does not know', () => {
  it('says in every cell that it cannot be shown here, and draws no control', () => {
    const unknown = {
      ...LISTENS,
      ratingDisplay: 'DIAL',
    } as unknown as SurveyQuestion;
    const { cells, host } = grid(unknown);

    expect(
      cells().map((cell) => said(cell.querySelector('.cell-said'))),
    ).toEqual(Array(4).fill('This question cannot be shown here.'));
    expect(host.querySelector('input')).toBeNull();
  });
});
