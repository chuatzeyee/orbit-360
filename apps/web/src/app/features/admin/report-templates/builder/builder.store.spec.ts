import type {
  ReportTemplateVersionDetail,
  ReportTemplateVersionId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  clearBackendMode,
  setBackendMode,
} from '../../../../core/backend/backend-mode';
import * as platformDesign from '../../../../core/backend/platform/adapters/every-comment';
import { answer, fail } from '../testing/api.stand-in';
import {
  STANDARD_DEFINITION,
  TEMPLATE_ID,
  aDetail,
  aPublishedDetail,
} from '../testing/templates.testing';
import { changePage } from './model/page-edits';
import {
  BLANK,
  aDesignDetail,
  loadedBuilder,
  setUpBuilder,
} from './testing/builder.testing';

const refusal = (code: string, details?: unknown) =>
  new ApiFailure(409, code as ApiFailure['code'], 'Refused.', details, 'req-9');

const renamed = (name: string) => (design: typeof BLANK) =>
  changePage(design, 0, (page) => ({ ...page, name }));

describe('BuilderStore', () => {
  it('reads a draft that is a design, with nothing changed and nothing to put right', () => {
    const { store } = loadedBuilder();

    expect(store.state().kind).toBe('READY');
    expect(store.design()).toEqual(BLANK);
    expect(store.readOnly()).toBe(false);
    expect(store.dirty()).toBe(false);
    expect(store.canUndo()).toBe(false);
    expect(store.problems()).toEqual([]);
  });

  it('reads a draft of the first schema as the design it becomes', () => {
    const { store } = loadedBuilder(aDetail(STANDARD_DEFINITION));

    expect(store.design()?.schemaVersion).toBe(2);
    expect(store.design()?.pages.length).toBeGreaterThan(0);
  });

  it('undoes an edit back to the stored design, and does it again', () => {
    const { store } = loadedBuilder();

    store.edit(renamed('Opening'));
    expect(store.page()?.name).toBe('Opening');
    expect(store.dirty()).toBe(true);
    expect(store.canUndo()).toBe(true);

    store.undo();
    expect(store.design()).toBe(store.design());
    expect(store.page()?.name).toBe(BLANK.pages[0].name);
    expect(store.dirty()).toBe(false);
    expect(store.canRedo()).toBe(true);

    store.redo();
    expect(store.page()?.name).toBe('Opening');
    expect(store.canRedo()).toBe(false);
  });

  it('gathers edits of one key made without a rest into one step', () => {
    const { store } = loadedBuilder();

    store.edit(renamed('O'), 'page.name');
    store.edit(renamed('Op'), 'page.name');
    store.edit(renamed('Ope'), 'page.name');
    store.undo();

    expect(store.page()?.name).toBe(BLANK.pages[0].name);
    expect(store.canUndo()).toBe(false);
  });

  it('keeps the page shown within the design, and lets go of a block that is gone', () => {
    const { store } = loadedBuilder();
    const first = BLANK.pages[0].blocks[0];

    store.select(99);
    expect(store.pageIndex()).toBe(BLANK.pages.length - 1);

    store.select(0, first.id);
    expect(store.block()?.id).toBe(first.id);
    store.select(0, 'no-such-block');
    expect(store.block()).toBeNull();
  });

  describe('in a workspace of the platform, which publishes only a design that shows every comment', () => {
    beforeEach(() => setBackendMode('platform'));
    afterEach(() => clearBackendMode());

    it('says before any call that a design with no full comments block needs one, and where', () => {
      const { store } = loadedBuilder();

      expect(store.problems()).toEqual([
        {
          path: 'pages',
          message:
            'Add a Comments block that shows all questions and every group. A report must show every comment',
        },
      ]);
    });

    it('finds nothing to put right once a comments block takes every question and every group', () => {
      const { store } = loadedBuilder(aDesignDetail(platformDesign.withEveryComment(BLANK)));

      expect(store.problems()).toEqual([]);
    });
  });

  it('says a design with no name has that to put right', () => {
    const { store } = loadedBuilder();

    store.rename('  ');

    expect(store.problems()).toEqual([
      { path: 'name', message: 'Give the template a name.' },
    ]);
  });

  it('saves the whole draft with the token it was read with, and keeps the history', () => {
    const { store, calls } = loadedBuilder();
    store.edit(renamed('Opening'));
    store.rename('Mine ');

    store.save();

    expect(store.saving()).toBe(true);
    expect(calls.save[0].request).toEqual({
      editCounter: 3,
      name: 'Mine',
      description: aDesignDetail().description,
      definition: store.design(),
    });
    const saved = aDesignDetail(store.design() ?? BLANK, { name: 'Mine' });
    answer(calls.save[0], {
      ...saved,
      draft: saved.draft && { ...saved.draft, editCounter: 4 },
    });

    expect(store.saving()).toBe(false);
    expect(store.dirty()).toBe(false);
    expect(store.canUndo()).toBe(true);

    store.edit(renamed('Again'));
    store.save();
    expect(calls.save[1].request.editCounter).toBe(4);
  });

  it('keeps every change when the draft was saved elsewhere meanwhile, and offers the current one', () => {
    const { store, calls } = loadedBuilder();
    store.edit(renamed('Opening'));
    store.save();
    fail(calls.save[0], refusal('REPORT_TEMPLATE_STALE'));

    expect(store.stale()).toBe(true);
    expect(store.notice()).not.toBeNull();
    expect(store.page()?.name).toBe('Opening');
    expect(store.dirty()).toBe(true);

    store.loadCurrent();
    answer(calls.get[1], aDesignDetail());
    expect(store.stale()).toBe(false);
    expect(store.page()?.name).toBe(BLANK.pages[0].name);
  });

  it('puts a name another template has beside the name', () => {
    const { store, calls } = loadedBuilder();
    store.rename('Taken');
    store.save();
    fail(calls.save[0], refusal('REPORT_TEMPLATE_NAME_TAKEN'));

    expect(store.problems().map(({ path }) => path)).toEqual(['name']);
  });

  it('shows a published template with no draft read only, as its latest version', () => {
    const { store, calls } = setUpBuilder();
    store.load(TEMPLATE_ID);
    answer(calls.get[0], aPublishedDetail());
    expect(calls.version[0].request).toBe('v-2');
    answer(calls.version[0], {
      id: 'v-2' as ReportTemplateVersionId,
      definition: BLANK,
    } as unknown as ReportTemplateVersionDetail);

    expect(store.readOnly()).toBe(true);
    expect(store.design()).toEqual(BLANK);

    store.edit(renamed('Never'));
    expect(store.page()?.name).toBe(BLANK.pages[0].name);
    expect(store.dirty()).toBe(false);
    expect(store.problems()).toEqual([]);
  });

  it('publishes with the token, says which version it made, and reads the template again', () => {
    const { store, calls } = loadedBuilder();

    store.publish();
    expect(calls.publish[0].request).toEqual({ editCounter: 3 });
    answer(calls.publish[0], {
      versionNumber: 1,
    } as ReportTemplateVersionDetail);

    expect(store.published()).toBe(1);
    expect(calls.get).toHaveLength(2);
  });

  it('asks the canvas to play an entrance again each time it is asked', () => {
    const { store } = loadedBuilder();

    store.play(null);
    store.play('b');

    expect(store.replay()).toEqual({ blockId: 'b', turn: 2 });
  });
});
