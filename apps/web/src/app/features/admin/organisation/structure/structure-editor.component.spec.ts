import { TestBed } from '@angular/core/testing';
import { NO_STRUCTURE } from '@orbit360/contract';
import type {
  OrgLevelId,
  OrgStructureDetail,
  SaveOrgLevelsRequest,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { SiteSettingsStore } from '../../../../core/site/site-settings.store';
import { withStructure } from '../../../../core/site/site.testing';
import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../../dashboard/render.testing';
import { OrganisationApi } from '../organisation.api';
import { StructureEditorComponent } from './structure-editor.component';

const id = (n: number) =>
  `0f000000-0000-4000-8000-00000000000${n}` as OrgLevelId;

/** Two levels in use: 3 Divisions, 12 Labs, 40 people in the Labs. */
const HELD: OrgStructureDetail = {
  levels: [
    {
      id: id(1),
      singular: 'Division',
      plural: 'Divisions',
      unitCount: 3,
      peopleCount: 9,
    },
    {
      id: id(2),
      singular: 'Lab',
      plural: 'Labs',
      unitCount: 12,
      peopleCount: 40,
    },
  ],
  nameLevelId: id(1),
  editCounter: 4,
};
const UNDECIDED: OrgStructureDetail = {
  levels: [],
  nameLevelId: null,
  editCounter: 0,
};

function open(inputs: Record<string, unknown> = {}) {
  const reads: Subject<OrgStructureDetail>[] = [];
  const saves: {
    request: SaveOrgLevelsRequest;
    answer: Subject<OrgStructureDetail>;
  }[] = [];
  const removals: {
    id: string;
    editCounter: number;
    answer: Subject<OrgStructureDetail>;
  }[] = [];
  const api = {
    structure: () => {
      const answer = new Subject<OrgStructureDetail>();
      reads.push(answer);
      return answer;
    },
    saveLevels: (request: SaveOrgLevelsRequest) => {
      const answer = new Subject<OrgStructureDetail>();
      saves.push({ request, answer });
      return answer;
    },
    removeLevel: (levelId: string, editCounter: number) => {
      const answer = new Subject<OrgStructureDetail>();
      removals.push({ id: levelId, editCounter, answer });
      return answer;
    },
  };
  const fixture = render(StructureEditorComponent, inputs, [
    { provide: OrganisationApi, useValue: api },
    withStructure(NO_STRUCTURE),
  ]);
  const root = fixture.nativeElement as HTMLElement;
  const field = (name: string) => {
    const found = root.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${name}"]`,
    );
    if (!found) throw new Error(`no field named ${name}`);
    return found;
  };
  const press = async (name: string, within: ParentNode = root) => {
    const control = Array.from(
      within.querySelectorAll<HTMLElement>('button'),
    ).find(
      (each) => said(each) === name || each.getAttribute('aria-label') === name,
    );
    if (!control) throw new Error(`no button named ${name}`);
    control.click();
    await settle(fixture);
  };
  return {
    fixture,
    root,
    reads,
    saves,
    removals,
    field,
    press,
    names: () =>
      Array.from(
        root.querySelectorAll<HTMLInputElement>('.level input'),
        (input) => input.value,
      ),
    dialog: () => root.querySelector('dialog[open]'),
    async load(structure: OrgStructureDetail = HELD) {
      reads.at(-1)?.next(structure);
      await settle(fixture);
    },
    async type(name: string, text: string) {
      const input = field(name);
      input.value = text;
      input.dispatchEvent(
        new Event(input.tagName === 'SELECT' ? 'change' : 'input', {
          bubbles: true,
        }),
      );
      await settle(fixture);
    },
  };
}

const refused = (code: string, details?: unknown) =>
  new ApiFailure(409, code as never, 'No.', details, 'req-1');

describe('StructureEditorComponent', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => document.body.replaceChildren());

  it('shows the levels from the top down, each with its name and plural, and nothing to save until one changes', async () => {
    const editor = open();
    await editor.load();

    expect(editor.names()).toEqual(['Division', 'Divisions', 'Lab', 'Labs']);
    expect(allSaid(editor.root, '.holds')).toEqual(['3 Divisions', '12 Labs']);
    expect(editor.field('name-level').value).not.toBe('');
    expect(
      editor.root.querySelector<HTMLButtonElement>('button[type="submit"]')
        ?.disabled,
    ).toBe(true);
  });

  it('a rename is saved whole, and the rest of the application has the new word at once', async () => {
    const editor = open();
    await editor.load();

    await editor.type('level-2-name', ' Studio ');
    await editor.type('level-2-plural', 'Studios');
    await editor.press('Save');

    expect(editor.saves[0].request).toEqual({
      levels: [
        { id: id(1), singular: 'Division', plural: 'Divisions' },
        { id: id(2), singular: 'Studio', plural: 'Studios' },
      ],
      nameLevel: 0,
      editCounter: 4,
    });
    editor.saves[0].answer.next({
      ...HELD,
      levels: [
        HELD.levels[0],
        { ...HELD.levels[1], singular: 'Studio', plural: 'Studios' },
      ],
      editCounter: 5,
    });
    editor.saves[0].answer.complete();
    await settle(editor.fixture);

    expect(TestBed.inject(SiteSettingsStore).words().one(id(2))).toBe('Studio');
  });

  it('proposes the plural of a new level until one is typed, and offers no seventh level', async () => {
    const editor = open();
    await editor.load();

    await editor.press('Add level');
    await editor.type('level-3-name', 'Team');
    expect(editor.field('level-3-plural').value).toBe('Teams');
    await editor.type('level-3-plural', 'Crews');
    await editor.type('level-3-name', 'Squad');
    expect(editor.field('level-3-plural').value).toBe('Crews');

    await editor.press('Add level');
    await editor.press('Add level');
    await editor.press('Add level');
    const add = Array.from(editor.root.querySelectorAll('button')).find(
      (each) => said(each) === 'Add level',
    );
    expect(editor.root.querySelectorAll('.level')).toHaveLength(6);
    expect(add?.disabled).toBe(true);
  });

  it('says beside the field what is missing or said twice, and sends nothing', async () => {
    const editor = open();
    await editor.load();
    await editor.press('Add level');
    await editor.press('Add level');
    await editor.type('level-4-name', 'lab');
    await editor.press('Save');

    expect(editor.saves).toHaveLength(0);
    // Both of two levels that share a word are marked, not the second alone.
    expect(allSaid(editor.root, '.field-error')).toEqual([
      'Another level has this name.',
      'Another level has this name.',
      'Enter a name.',
      'Enter a name.',
      'Another level has this name.',
      'Another level has this name.',
    ]);
    // Every level at fault is drawn whole, and the first field at fault is in hand: a reader hears what is wrong with it.
    expect(
      Array.from(editor.root.querySelectorAll('.level'), (row) =>
        row.classList.contains('open'),
      ),
    ).toEqual([false, true, true, true]);
    expect(document.activeElement).toBe(editor.field('level-2-name'));
  });

  it('takes two spellings of one name for the same name', async () => {
    const editor = open();
    await editor.load();
    await editor.type('level-1-name', 'Cafe\u0301');
    await editor.type('level-2-name', '\uff23\uff41\uff46\u00e9');
    await editor.press('Save');

    expect(editor.saves).toHaveLength(0);
    expect(allSaid(editor.root, '.field-error')).toContain(
      'Another level has this name.',
    );
  });

  it('a full name has a plural: the one proposed for thirty characters is taken', async () => {
    const editor = open();
    await editor.load();
    await editor.press('Add level');
    await editor.type('level-3-name', 'Strategic Business Directorate');

    expect(editor.field('level-3-plural').value).toBe(
      'Strategic Business Directorates',
    );
    expect(editor.field('level-3-name').getAttribute('maxlength')).toBe('30');
    expect(editor.field('level-3-plural').getAttribute('maxlength')).toBe('32');
    await editor.press('Save');
    expect(allSaid(editor.root, '.field-error')).toEqual([]);
    expect(editor.saves).toHaveLength(1);
  });

  it('the plural of a level already saved follows its new name, unless the organisation wrote its own', async () => {
    const editor = open();
    await editor.load({
      ...HELD,
      levels: [
        HELD.levels[0],
        { ...HELD.levels[1], singular: 'Faculty', plural: 'Staff' },
      ],
    });

    await editor.type('level-1-name', 'Zone');
    expect(editor.field('level-1-plural').value).toBe('Zones');
    await editor.type('level-2-name', 'School');
    expect(editor.field('level-2-plural').value).toBe('Staff');

    // The question about removing is asked in the words on screen.
    await editor.press('Remove Zone');
    expect(said((editor.dialog() as Element).querySelector('h2'))).toBe(
      'Remove Zones?',
    );
  });

  it('keeps two levels that both hold entries in their order, and lets an empty one move', async () => {
    const editor = open();
    await editor.load();
    const disabled = (label: string) =>
      editor.root.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`,
      )?.disabled;

    expect(disabled('Move down Division')).toBe(true);
    expect(disabled('Move up Lab')).toBe(true);

    await editor.press('Add level');
    await editor.type('level-3-name', 'Team');
    await editor.press('Move up Team');
    expect(editor.names().filter((_, at) => at % 2 === 0)).toEqual([
      'Division',
      'Team',
      'Lab',
    ]);
  });

  it('asks before removing a level that holds entries, saying what goes and who moves', async () => {
    const editor = open();
    await editor.load();
    await editor.type('level-1-name', 'Group');

    await editor.press('Remove Lab');
    const dialog = editor.dialog() as Element;
    expect(said(dialog.querySelector('h2'))).toBe('Remove Labs?');
    expect(allSaid(dialog, 'p')).toContain(
      // In the words on screen: the level above was just renamed.
      '12 Labs go, 40 people move up to their Group. This cannot be undone.',
    );
    await editor.press('Keep it', dialog);
    expect(editor.removals).toHaveLength(0);

    await editor.press('Remove Lab');
    await editor.press('Remove', editor.dialog() as Element);
    expect(editor.removals.map((each) => [each.id, each.editCounter])).toEqual([
      [id(2), 4],
    ]);
    editor.removals[0].answer.next({
      levels: [{ ...HELD.levels[0], peopleCount: 49 }],
      nameLevelId: id(1),
      editCounter: 5,
    });
    await settle(editor.fixture);

    // What was typed in the other row is kept.
    expect(editor.names()).toEqual(['Group', 'Groups']);
  });

  it('says of the top level that its people are left without one', async () => {
    const editor = open();
    await editor.load();

    await editor.press('Remove Division');
    expect(allSaid(editor.dialog() as Element, 'p')).toContain(
      '3 Divisions go, 9 people are left without a Division. This cannot be undone.',
    );
  });

  it('says nothing of people where a level holds none', async () => {
    const editor = open();
    await editor.load({
      ...HELD,
      levels: [
        HELD.levels[0],
        { ...HELD.levels[1], unitCount: 1, peopleCount: 0 },
      ],
    });

    await editor.press('Remove Lab');
    expect(allSaid(editor.dialog() as Element, 'p')).toContain(
      '1 Lab goes. This cannot be undone.',
    );
  });

  it('names the entries that would share a name once a level has gone', async () => {
    const editor = open();
    await editor.load();
    await editor.press('Remove Division');
    await editor.press('Remove', editor.dialog() as Element);
    editor.removals[0].answer.error(
      refused('ORG_LEVEL_CLASH', { names: ['Crew', 'Yard'] }),
    );
    await settle(editor.fixture);

    expect(allSaid(editor.root, '[role="alert"] p')).toEqual([
      'Crew and Yard would each be the name of two Labs. Rename one of each first.',
    ]);
  });

  it('a new level above entries is asked about once, then sent again to be filled', async () => {
    const editor = open();
    await editor.load();
    await editor.press('Add level');
    await editor.type('level-3-name', 'Group');
    await editor.press('Move up Group');
    await editor.press('Save');

    editor.saves[0].answer.error(
      refused('ORG_LEVEL_NEEDS_FILL', { levels: [1], unitsToAdd: 3 }),
    );
    await settle(editor.fixture);
    const dialog = editor.dialog() as Element;
    expect(allSaid(dialog, 'p')).toContain(
      '3 Groups are added, each named after its Division.',
    );
    await editor.press('Add', dialog);

    expect(editor.saves[1].request.fill).toBe('CARRY');
    expect(
      editor.saves[1].request.levels.map((level) => level.singular),
    ).toEqual(['Division', 'Group', 'Lab']);
  });

  it('offers the latest when someone else changed the structure first', async () => {
    const editor = open();
    await editor.load();
    await editor.type('level-1-name', 'Group');
    await editor.press('Save');

    editor.saves[0].answer.error(refused('ORG_STRUCTURE_STALE'));
    await settle(editor.fixture);
    expect(allSaid(editor.root, '[role="alert"] p')).toEqual([
      'Someone else changed the structure.',
    ]);
    await editor.press('Load the latest');
    expect(editor.reads).toHaveLength(2);
  });

  it('in the set-up, starts from a shape or from none, and an organisation with no levels is saved as such', async () => {
    const editor = open({ shapes: true, bare: true });
    await editor.load(UNDECIDED);

    expect(allSaid(editor.root, '.shape')).toEqual([
      'No levels',
      'Two levels',
      'Four levels',
    ]);
    expect(editor.root.querySelector('button[type="submit"]')).toBeNull();
    await editor.press('Two levels');
    expect(editor.root.querySelectorAll('.level')).toHaveLength(2);
    expect(editor.fixture.componentInstance.edited()).toBe(false);
    await editor.press('No levels');
    expect(editor.root.querySelectorAll('.level')).toHaveLength(0);
    expect(editor.fixture.componentInstance.flat()).toBe(true);

    const saved = editor.fixture.componentInstance.save();
    await settle(editor.fixture);
    expect(editor.saves[0].request).toEqual({
      levels: [],
      nameLevel: null,
      editCounter: 0,
    });
    editor.saves[0].answer.next({ ...UNDECIDED, editCounter: 1 });
    editor.saves[0].answer.complete();
    expect(await saved).toBe(true);
    await settle(editor.fixture);
    // Decided once, the shapes are not offered again.
    expect(editor.root.querySelector('.shapes')).toBeNull();
  });

  it('in the set-up, a shape is not offered over names that were typed, and what was typed can be kept for later', async () => {
    const editor = open({ shapes: true, bare: true });
    await editor.load(UNDECIDED);
    await editor.press('Two levels');
    await editor.type('level-1-name', 'Faculty');

    // A press on a shape now would replace what was typed.
    expect(editor.root.querySelector('.shapes')).toBeNull();
    expect(editor.fixture.componentInstance.edited()).toBe(true);
    const draft = editor.fixture.componentInstance.draftNow();
    expect(draft?.rows.map((row) => row.singular)).toEqual(['Faculty', 'Team']);

    // The step is left and come back to: the names are as they were typed.
    const again = open({ shapes: true, bare: true, draft });
    await again.load(UNDECIDED);
    expect(again.names()).toEqual(['Faculty', 'Faculties', 'Team', 'Teams']);
    expect(again.root.querySelector('.shapes')).toBeNull();

    // Unless the structure was changed meanwhile.
    const stale = open({ shapes: true, bare: true, draft });
    await stale.load({ ...UNDECIDED, editCounter: 1 });
    expect(stale.names()).toEqual([]);
  });

  it('a new top level is said to be named after the organisation', async () => {
    const editor = open();
    await editor.load();
    await editor.press('Add level');
    await editor.type('level-3-name', 'Country');
    await editor.press('Move up Country');
    await editor.press('Move up Country');
    await editor.press('Save');
    editor.saves[0].answer.error(
      refused('ORG_LEVEL_NEEDS_FILL', { levels: [0], unitsToAdd: 1 }),
    );
    await settle(editor.fixture);

    expect(allSaid(editor.dialog() as Element, 'p')).toContain(
      '1 Country is added, named after the organisation.',
    );
  });

  it('says when the structure cannot be read, with a way to try again', async () => {
    const editor = open();
    editor.reads[0].error(new Error('offline'));
    await settle(editor.fixture);

    expect(allSaid(editor.root, '[role="alert"] p')).toEqual([
      'The structure could not be loaded.',
    ]);
    await editor.press('Try again');
    expect(editor.reads).toHaveLength(2);
  });
});
