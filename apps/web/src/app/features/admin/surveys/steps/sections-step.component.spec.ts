import type { SectionId, SurveyDetail } from '@orbit360/contract';
import { changeSection } from '../draft/draft-edits';
import type { SurveyDraftStore } from '../survey-draft.store';
import {
  allSaid,
  control,
  found,
  letDialogsOpen,
  render,
  said,
  settle,
  type,
} from '../testing/render.testing';
import { aStoreSetUp } from '../testing/store.testing';
import {
  aDefinition,
  aDetail,
  aRating,
  aSection,
  anId,
} from '../testing/survey.testing';
import { SectionsStepComponent } from './sections-step.component';

const [A, B, C] = [anId<SectionId>(1), anId<SectionId>(2), anId<SectionId>(3)];

/** Sections A, B and C; A holds three questions, B one and C none. */
const three = () =>
  aDetail({
    definition: aDefinition({
      sections: [
        aSection(1, {
          name: 'A',
          description: 'The first.',
          questions: [aRating(101), aRating(102), aRating(103)],
        }),
        aSection(2, { name: 'B' }),
        aSection(3, { name: 'C', questions: [] }),
      ],
    }),
  });

function draw(detail: SurveyDetail = three()) {
  const setUp = aStoreSetUp();
  let store!: SurveyDraftStore;
  const fixture = render(
    SectionsStepComponent,
    {},
    setUp.providers,
    () => (store = setUp.opened(detail)),
  );
  const root = fixture.nativeElement as HTMLElement;
  const rows = () =>
    Array.from(root.querySelectorAll<HTMLElement>('ol.sections > li'));
  return {
    ...setUp,
    fixture,
    root,
    store,
    rows,
    names: () => store.draft().sections.map((section) => section.name),
    async press(words: string, row?: HTMLElement) {
      control(row ?? root, words).click();
      await settle(fixture);
    },
  };
}

describe('SectionsStepComponent', () => {
  beforeEach(() => letDialogsOpen());
  afterEach(() => document.body.replaceChildren());

  it('opens with its plain name as the page’s heading', () => {
    const { root } = draw();

    expect(said(root.querySelector('h1'))).toBe('Sections');
    expect(said(root.querySelector('.step-count'))).toBe('Step 2 of 4');
  });

  it('lists each section with its position, its name, its description and how many questions it holds', () => {
    const { rows } = draw();

    expect(allSaid(rows()[0], '.n, .name, .about, .count')).toEqual([
      '1',
      'A',
      'The first.',
      '3 questions',
    ]);
    expect(allSaid(rows()[1], '.n, .name, .count')).toEqual([
      '2',
      'B',
      '1 question',
    ]);
    expect(allSaid(rows()[2], '.n, .name, .count')).toEqual([
      '3',
      'C',
      'No questions yet',
    ]);
  });

  it('gives every section its actions as buttons that are always there, each named for its section', () => {
    const { rows } = draw();

    expect(allSaid(rows()[1], 'button')).toEqual([
      'Edit',
      'Move up',
      'Move down',
      'Remove',
    ]);
    expect(
      rows()[1].querySelectorAll('button[hidden], button[tabindex="-1"]'),
    ).toHaveLength(0);
    expect(control(rows()[1], 'Edit').getAttribute('aria-label')).toBe(
      'Edit section 2, B',
    );
    expect(control(rows()[1], 'Remove').getAttribute('aria-label')).toBe(
      'Remove section 2, B',
    );
    expect(control(rows()[1], 'Move up').getAttribute('aria-label')).toBe(
      'Move up, section 2, B',
    );
  });

  describe('the editor', () => {
    it('"Add section" adds a section at the end and opens its two fields, with focus on its name', async () => {
      const { root, rows, names, press } = draw();

      await press('Add section');

      expect(names()).toEqual(['A', 'B', 'C', '']);
      const name = found<HTMLInputElement>(rows()[3], 'input');
      expect(said(root.querySelector(`label[for="${name.id}"]`))).toBe(
        'Section name',
      );
      expect(rows()[3].querySelector('textarea')).not.toBeNull();
      expect(document.activeElement).toBe(name);
    });

    it('moving from the name to the description keeps both fields, until "Done" is pressed', async () => {
      const { fixture, rows, store, press } = draw();
      await press('Add section');
      const row = () => rows()[3];

      type(found<HTMLInputElement>(row(), 'input'), 'Leading people');
      found<HTMLInputElement>(row(), 'input').dispatchEvent(
        new FocusEvent('blur'),
      );
      found<HTMLTextAreaElement>(row(), 'textarea').focus();
      await settle(fixture);

      expect(row().querySelector('input')).not.toBeNull();
      type(found<HTMLTextAreaElement>(row(), 'textarea'), 'How people lead.');
      await settle(fixture);
      expect(row().querySelector('input')).not.toBeNull();

      await press('Close', row());

      expect(row().querySelector('input, textarea')).toBeNull();
      expect(allSaid(row(), '.name, .about')).toEqual([
        'Leading people',
        'How people lead.',
      ]);
      expect(store.draft().sections[3]).toMatchObject({
        name: 'Leading people',
        description: 'How people lead.',
      });
    });

    it('"Edit" opens the fields of a section with what it holds, and one editor is open at a time', async () => {
      const { rows, press } = draw();

      await press('Edit', rows()[0]);
      expect(found<HTMLInputElement>(rows()[0], 'input').value).toBe('A');
      expect(found<HTMLTextAreaElement>(rows()[0], 'textarea').value).toBe(
        'The first.',
      );

      await press('Edit', rows()[1]);
      expect(rows()[0].querySelector('input')).toBeNull();
      expect(found<HTMLInputElement>(rows()[1], 'input').value).toBe('B');
    });
  });

  describe('order', () => {
    it('"Move up" on C twice puts it first, and every number shown is a position', async () => {
      const { rows, names, press } = draw();

      await press('Move up', rows()[2]);
      await press('Move up', rows()[1]);

      expect(names()).toEqual(['C', 'A', 'B']);
      expect(rows().map((row) => said(row.querySelector('.n')))).toEqual([
        '1',
        '2',
        '3',
      ]);
    });

    it('a move announces the new position and keeps focus on the moved section’s button', async () => {
      const { rows, press } = draw();
      control(rows()[2], 'Move up').focus();

      await press('Move up', rows()[2]);

      expect(said(rows()[1].querySelector('[role="status"]'))).toBe(
        'C moved to position 2 of 3.',
      );
      expect(document.activeElement).toBe(control(rows()[1], 'Move up'));
    });
  });

  describe('removing', () => {
    it('a section that holds questions asks first, in a dialog that names the number of questions', async () => {
      const { root, rows, names, press } = draw();

      await press('Remove', rows()[0]);

      const dialog = found<HTMLDialogElement>(root, 'dialog');
      expect(dialog.open).toBe(true);
      expect(said(dialog.querySelector('h2'))).toBe(
        'Remove this section and its 3 questions?',
      );
      expect(allSaid(dialog, 'button')).toEqual(['Remove section', 'Keep it']);
      expect(names()).toEqual(['A', 'B', 'C']);
    });

    it('"Remove section" removes the section with its questions; "Keep it" removes nothing', async () => {
      const kept = draw();
      await kept.press('Remove', kept.rows()[0]);
      await kept.press('Keep it');
      expect(kept.names()).toEqual(['A', 'B', 'C']);

      const removed = draw();
      await removed.press('Remove', removed.rows()[0]);
      await removed.press('Remove section');
      expect(removed.names()).toEqual(['B', 'C']);
      expect(found<HTMLDialogElement>(removed.root, 'dialog').open).toBe(false);
    });

    it('says "question" for a section that holds one', async () => {
      const { root, rows, press } = draw();

      await press('Remove', rows()[1]);

      expect(said(root.querySelector('dialog h2'))).toBe(
        'Remove this section and its 1 question?',
      );
    });

    it('a section with no question is removed at once', async () => {
      const { root, rows, names, press } = draw();

      await press('Remove', rows()[2]);

      expect(names()).toEqual(['A', 'B']);
      expect(found<HTMLDialogElement>(root, 'dialog').open).toBe(false);
    });
  });

  describe('what is wrong, beside its section', () => {
    it('a section with no name says nothing until the person tries to move on, then says that it needs one', async () => {
      const { fixture, rows, store } = draw();
      store.edit(changeSection(B, { name: '' }));
      await settle(fixture);
      expect(rows()[1].querySelector('.field-error')).toBeNull();
      expect(said(rows()[1].querySelector('.name'))).toBe('No name yet');

      expect(await store.moveTo('sections', 'questions')).toBe('sections');
      await settle(fixture);

      expect(said(rows()[1].querySelector('.field-error'))).toBe(
        'Enter a name for this section.',
      );
      expect(rows()[0].querySelector('.field-error')).toBeNull();
    });

    it('ties the message to the name field while the section’s editor is open', async () => {
      const { fixture, rows, store, press } = draw();
      store.edit(changeSection(B, { name: '' }));
      await store.moveTo('sections', 'questions');
      await settle(fixture);

      await press('Edit', rows()[1]);

      const name = found<HTMLInputElement>(rows()[1], 'input');
      expect(name.getAttribute('aria-invalid')).toBe('true');
      expect(said(rows()[1].querySelector('.field-error'))).toBe(
        'Enter a name for this section.',
      );
    });

    it('a survey with no section says that one is needed, once the person has tried to move on', async () => {
      const { fixture, root, store } = draw(
        aDetail({ definition: aDefinition({ sections: [] }) }),
      );
      expect(said(root.querySelector('.none'))).toBe(
        'No sections yet',
      );
      expect(root.querySelector('.field-error')).toBeNull();

      await store.moveTo('sections', 'questions');
      await settle(fixture);

      expect(said(root.querySelector('.field-error'))).toBe(
        'Add at least one section.',
      );
    });
  });

  it('shows a name that looks like markup exactly as typed', () => {
    const { root, rows } = draw(
      aDetail({
        definition: aDefinition({
          sections: [aSection(1, { name: '<i>Teamwork</i>' })],
        }),
      }),
    );

    expect(said(rows()[0].querySelector('.name'))).toBe('<i>Teamwork</i>');
    expect(root.querySelector('i')).toBeNull();
  });

  it('marks what the workspace’s summary leads to: each section’s "Edit" button, and "Add section"', () => {
    const { root } = draw();

    expect(said(root.querySelector(`[id="item-${A}"]`))).toBe('Edit');
    expect(said(root.querySelector(`[id="item-${C}"]`))).toBe('Edit');
    expect(said(root.querySelector('[id="item-survey"]'))).toBe('Add section');
  });

  describe('pictures', () => {
    it('an open saved section shows its pictures editor under its description fields', async () => {
      const { root, rows, press } = draw();
      expect(root.querySelector('app-picture-editor')).toBeNull();

      await press('Edit', rows()[0]);

      const editor = found(rows()[0], '.what > app-picture-editor');
      expect(editor.previousElementSibling?.getAttribute('data-at')).toBe(`${A}:description`);
      expect(found(editor, 'input.picker').getAttribute('aria-label')).toBe(
        'Add picture to section 1, A',
      );
    });

    it('a section just added says to save it first', async () => {
      const { rows, press } = draw();

      await press('Add section');

      expect(said(rows()[3].querySelector('app-picture-editor app-callout'))).toBe(
        'Save the section first to add pictures.',
      );
      expect(rows()[3].querySelector('input[type="file"]')).toBeNull();
    });
  });
});
