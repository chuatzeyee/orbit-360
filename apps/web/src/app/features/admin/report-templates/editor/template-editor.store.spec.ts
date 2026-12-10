import { TestBed } from '@angular/core/testing';
import type {
  ReportTemplateVersionDetail,
  ReportTemplateVersionId,
  SurveyDetail,
  SurveyVersionDetail,
  SurveyVersionId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { answer, fail, standInApi } from '../testing/api.stand-in';
import {
  STANDARD_DEFINITION,
  SURVEY_DEFINITION,
  TEMPLATE_ID,
  aDetail,
  aPublishedDetail,
} from '../testing/templates.testing';
import { removeBlock } from './definition-edits';
import { TemplateEditorStore } from './template-editor.store';

function setUp() {
  const { calls, provider } = standInApi();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provider, TemplateEditorStore],
  });
  const store = TestBed.inject(TemplateEditorStore);
  return { store, calls };
}

function loaded() {
  const set = setUp();
  set.store.load(TEMPLATE_ID);
  answer(set.calls.get[0], aDetail());
  return set;
}

const refusal = (code: string, details?: unknown) =>
  new ApiFailure(409, code as ApiFailure['code'], 'Refused.', details, 'req-9');

describe('TemplateEditorStore', () => {
  it('reads the template, then the survey version it is for', () => {
    const { store, calls } = loaded();

    expect(store.state().kind).toBe('READY');
    expect(store.definition()).toEqual(STANDARD_DEFINITION);
    expect(store.name()).toBe('Team 360 report');
    expect(store.readOnly()).toBe(false);
    expect(store.dirty()).toBe(false);

    answer(calls.survey[0], {
      latestVersion: {
        id: 'sv-1' as SurveyVersionId,
        title: 'Team 360',
        versionNumber: 1,
      },
    } as SurveyDetail);
    expect(calls.surveyVersion[0].request).toBe('sv-1');
    answer(calls.surveyVersion[0], {
      definition: SURVEY_DEFINITION,
    } as SurveyVersionDetail);
    expect(store.survey()).toEqual(SURVEY_DEFINITION);
  });

  it('opens a template with no draft read only', () => {
    const { store, calls } = setUp();
    store.load(TEMPLATE_ID);
    answer(calls.get[0], aPublishedDetail());

    expect(store.readOnly()).toBe(true);
    expect(store.definition()).toBeNull();
    expect(calls.version[0].request).toBe('v-2');
    answer(calls.version[0], {
      definition: STANDARD_DEFINITION,
    } as ReportTemplateVersionDetail);
    expect(store.versionDefinition()).toEqual(STANDARD_DEFINITION);
  });

  it('marks an edit as unsaved, and saves the whole draft with the edit token it was loaded with', () => {
    const { store, calls } = loaded();
    const spread = STANDARD_DEFINITION.blocks.findIndex(
      (b) => b.kind === 'SPREAD',
    );

    store.edit((d) => removeBlock(d, spread));
    store.rename('Where you stand');
    expect(store.dirty()).toBe(true);

    store.save();
    expect(store.saving()).toBe(true);
    expect(calls.save[0].request).toEqual({
      editCounter: 3,
      name: 'Where you stand',
      description: null,
      definition: removeBlock(STANDARD_DEFINITION, spread),
    });
    answer(
      calls.save[0],
      aDetail(removeBlock(STANDARD_DEFINITION, spread), {
        name: 'Where you stand',
        draft: {
          definition: removeBlock(STANDARD_DEFINITION, spread),
          copyrightLine: null,
          editCounter: 4,
          problems: [{ path: 'blocks.2', message: 'Agreed but not built.' }],
        },
      }),
    );
    expect(store.dirty()).toBe(false);
    expect(store.saving()).toBe(false);
    expect(store.problems()).toContainEqual({
      path: 'blocks.2',
      message: 'Agreed but not built.',
    });

    store.save();
    expect(calls.save[1].request.editCounter).toBe(4);
  });

  it('keeps the changes when the save is refused as made from an earlier state, and offers the current draft', () => {
    const { store, calls } = loaded();
    store.rename('Mine');
    store.save();
    fail(calls.save[0], refusal('REPORT_TEMPLATE_STALE'));

    expect(store.stale()).toBe(true);
    expect(store.dirty()).toBe(true);
    expect(store.name()).toBe('Mine');

    store.loadCurrent();
    answer(calls.get[1], aDetail(STANDARD_DEFINITION, { name: 'Theirs' }));
    expect(store.stale()).toBe(false);
    expect(store.name()).toBe('Theirs');
    expect(store.dirty()).toBe(false);
  });

  it('puts each field the server refuses beside its setting', () => {
    const { store, calls } = loaded();
    store.rename('x');
    store.save();
    fail(
      calls.save[0],
      new ApiFailure(
        400,
        'VALIDATION_FAILED',
        'Refused.',
        {
          fields: [{ path: 'definition.blocks.1.title', message: 'Too long.' }],
        },
        'req-1',
      ),
    );

    expect(store.problems()).toContainEqual({
      path: 'blocks.1.title',
      message: 'Too long.',
    });
  });

  it('says beside the name that it is taken', () => {
    const { store, calls } = loaded();
    store.rename('team 360 report ');
    store.save();
    fail(calls.save[0], refusal('REPORT_TEMPLATE_NAME_TAKEN'));

    expect(store.problems()).toContainEqual({
      path: 'name',
      message: 'Another report template has this name. Choose another.',
    });
  });

  it('lists every problem when publishing is refused, and creates nothing', () => {
    const { store, calls } = loaded();
    const problems = [
      {
        path: 'scoring.competencies.0.questions',
        message: 'Choose a question for Leading.',
      },
    ];
    store.publish();
    expect(calls.publish[0].request).toEqual({ editCounter: 3 });
    fail(calls.publish[0], refusal('REPORT_TEMPLATE_INCOMPLETE', { problems }));

    expect(store.published()).toBeNull();
    expect(store.problems()).toEqual(problems);
    expect(store.publishing()).toBe(false);
  });

  it('publishes and reads the template again, now with no draft', () => {
    const { store, calls } = loaded();
    store.publish();
    answer(calls.publish[0], {
      id: 'v-1' as ReportTemplateVersionId,
      versionNumber: 1,
    } as ReportTemplateVersionDetail);

    expect(store.published()).toBe(1);
    answer(calls.get[1], aPublishedDetail());
    expect(store.readOnly()).toBe(true);
  });

  it('starts a new draft of a published template', () => {
    const { store, calls } = setUp();
    store.load(TEMPLATE_ID);
    answer(calls.get[0], aPublishedDetail());

    store.startDraft();
    answer(calls.startDraft[0], aDetail());
    expect(store.readOnly()).toBe(false);
    expect(store.definition()).toEqual(STANDARD_DEFINITION);
  });

  it('says it could not read the template, with the reference, and reads again', () => {
    const { store, calls } = setUp();
    store.load(TEMPLATE_ID);
    fail(
      calls.get[0],
      new ApiFailure(500, 'INTERNAL_ERROR', 'x', undefined, 'req-7'),
    );

    const state = store.state();
    expect(state.kind).toBe('FAILED');
    expect(state.kind === 'FAILED' && state.message.next).toContain('req-7');

    store.load(TEMPLATE_ID);
    expect(calls.get).toHaveLength(2);
  });
});
