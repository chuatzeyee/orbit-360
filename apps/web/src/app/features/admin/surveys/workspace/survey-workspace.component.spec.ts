import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  CreateSurveyRequest,
  QuestionId,
  SaveSurveyDraftRequest,
  SectionId,
  SurveyDetail,
  SurveyId,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { SessionService } from '../../../../core/auth';
import { addQuestion, changeSection, setDetails } from '../draft/draft-edits';
import { stepGuard } from '../step.guard';
import { SurveyApi } from '../survey-api.service';
import { SurveyDraftStore } from '../survey-draft.store';
import { allSaid, control, said } from '../testing/render.testing';
import {
  PRIYA,
  SURVEY,
  aDefinition,
  aDetail,
  aPublishedDetail,
  anId,
} from '../testing/survey.testing';
import { SurveyWorkspaceComponent } from './survey-workspace.component';

/** Stands for a step: it says which store it was given, and lets a test edit through it. */
@Component({ template: `<p class="stub">A step</p>` })
class StubStep {
  static stores: SurveyDraftStore[] = [];
  constructor() {
    StubStep.stores.push(inject(SurveyDraftStore));
  }
}

@Component({ template: `<p class="stub-page">Another page of the survey</p>` })
class StubPage {}

@Component({ template: `<p class="stub-list">The list</p>` })
class StubList {}

interface Sent<Request> {
  readonly request: Request;
  readonly answer: Subject<SurveyDetail>;
}

async function open(address: string) {
  StubStep.stores = [];
  const reads: Subject<SurveyDetail>[] = [];
  const saves: Sent<SaveSurveyDraftRequest>[] = [];
  const creates: Sent<CreateSurveyRequest>[] = [];
  const sent =
    <Request>(calls: Sent<Request>[]) =>
    (request: Request) => {
      const answer = new Subject<SurveyDetail>();
      calls.push({ request, answer });
      return answer;
    };
  const api = {
    get: () => {
      reads.push(new Subject<SurveyDetail>());
      return reads[reads.length - 1];
    },
    saveDraft: (_: SurveyId, request: SaveSurveyDraftRequest) =>
      sent(saves)(request),
    create: sent(creates),
  };
  const step = (path: string) => ({
    path,
    canActivate: [stepGuard],
    component: StubStep,
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'admin/surveys', pathMatch: 'full', component: StubList },
          {
            path: 'admin/surveys/:surveyId',
            component: SurveyWorkspaceComponent,
            providers: [SurveyDraftStore],
            children: [
              {
                path: '',
                pathMatch: 'full',
                canActivate: [stepGuard],
                children: [],
              },
              step('details'),
              step('sections'),
              step('questions'),
              step('review'),
              {
                path: 'overview',
                canActivate: [stepGuard],
                component: StubPage,
              },
              { path: 'preview', component: StubPage },
            ],
          },
        ],
        withComponentInputBinding(),
      ),
      { provide: SurveyApi, useValue: api },
      {
        provide: SessionService,
        useValue: {
          person: signal({ id: PRIYA.id }),
          lastSavedAt: signal(null),
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(address);
  const root = harness.routeNativeElement as HTMLElement;
  document.body.appendChild(harness.fixture.nativeElement as HTMLElement);
  // What follows an answer runs over several turns (the save, the move, the navigation,
  // the drawing), so each is given its turn before the page is read.
  const settle = async () => {
    for (let turn = 0; turn < 3; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve));
      await harness.fixture.whenStable();
      harness.detectChanges();
    }
  };
  return {
    harness,
    root,
    reads,
    saves,
    creates,
    settle,
    path: () => TestBed.inject(Router).url,
    store: () => StubStep.stores.at(-1) as SurveyDraftStore,
    /** Answers the read of the survey, and lets the workspace settle on its place. */
    async loaded(detail: SurveyDetail = aDetail()) {
      reads.at(-1)?.next(detail);
      await settle();
    },
    async press(words: string) {
      control(root, words).click();
      await settle();
    },
  };
}

const answerOf = (extra: Partial<SurveyDetail> = {}) =>
  aDetail({ editCounter: 8, ...extra });

/** The button of one step in the list of steps. */
const stepButton = (root: HTMLElement, name: string) =>
  Array.from(root.querySelectorAll<HTMLButtonElement>('.sec-list button')).find(
    (button) => said(button.querySelector('.step-name')) === name,
  );

describe('SurveyWorkspaceComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  describe('while the survey is read, and when it cannot be', () => {
    it('shows a loading state and no form: no step, no stepper and nothing that saves', async () => {
      const { root } = await open(`/admin/surveys/${SURVEY}/details`);

      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(root.querySelector('.stub, app-stepper, input')).toBeNull();
      expect(allSaid(root, 'button')).toEqual([]);
    });

    it('a survey that does not exist: the not-found state, a way back, and nothing that saves', async () => {
      const { root, reads, settle } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );

      reads[0].error(
        new ApiFailure(404, 'NOT_FOUND', 'Not found.', undefined, 'req-1'),
      );
      await settle();

      expect(said(root)).toContain('This survey no longer exists');
      expect(control(root, 'Back to surveys').getAttribute('href')).toBe(
        '/admin/surveys',
      );
      expect(root.querySelector('.stub, app-stepper, input')).toBeNull();
      expect(allSaid(root, 'button')).toEqual([]);
    });

    it('an address that is no identifier is not found, and nothing is asked of the server', async () => {
      const { root, reads } = await open(
        '/admin/surveys/not-an-identifier/details',
      );

      expect(said(root)).toContain('This survey no longer exists');
      expect(reads).toEqual([]);
    });

    it('a failed load says so with the reference and offers "Try again"; there is still no form', async () => {
      const { root, reads, settle, press, loaded } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );

      reads[0].error(
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-42'),
      );
      await settle();

      expect(allSaid(root, '[role="alert"] p')).toEqual([
        'This survey could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-42.',
      ]);
      expect(root.querySelector('.stub, app-stepper, input')).toBeNull();

      await press('Try again');
      expect(reads).toHaveLength(2);
      await loaded();
      expect(root.querySelector('.stub')).not.toBeNull();
    });
  });

  describe('the frame of the wizard', () => {
    it('draws one list of steps, each with its name and its state in words', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/sections`);
      await loaded();

      expect(root.querySelectorAll('app-stepper')).toHaveLength(1);
      expect(allSaid(root, '.sec-list .step-name')).toEqual([
        'Details',
        'Sections',
        'Questions',
        'Review',
      ]);
      expect(allSaid(root, '.sec-list .s')).toEqual([
        'Complete',
        '2 sections',
        '3 questions',
        'Ready to review',
      ]);
      expect(
        root.querySelector('.sec-list [aria-current="step"] .step-name')
          ?.textContent,
      ).toBe('Sections');
    });

    it('shows the breadcrumb back to the list, the survey’s title and its state as an icon and a word', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/details`);
      await loaded();

      expect(control(root, 'Surveys').getAttribute('href')).toBe(
        '/admin/surveys',
      );
      expect(said(root.querySelector('.top .survey-title'))).toBe(
        'Year-end 360 survey',
      );
      expect(said(root.querySelector('.top app-status'))).toBe('Draft');
      expect(root.querySelector('.top app-status svg')).not.toBeNull();
    });

    it('names the foot’s buttons for where they go, and offers "Save draft"', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/sections`);
      await loaded();

      expect(
        allSaid(root, '.wizard-foot .actions a, .wizard-foot .actions button'),
      ).toEqual(['Back to details', 'Save draft', 'Continue to questions']);
    });

    it('offers no way back on the first step and no way on from the last, where nothing is left to save', async () => {
      const first = await open(`/admin/surveys/${SURVEY}/details`);
      await first.loaded();
      expect(
        allSaid(
          first.root,
          '.wizard-foot .actions a, .wizard-foot .actions button',
        ),
      ).toEqual(['Save draft', 'Continue to sections']);

      TestBed.resetTestingModule();
      const last = await open(`/admin/surveys/${SURVEY}/review`);
      await last.loaded();
      expect(
        allSaid(
          last.root,
          '.wizard-foot .actions a, .wizard-foot .actions button',
        ),
      ).toEqual(['Back to questions']);
    });

    it('shows the save status under the steps: saved, then unsaved once something changes', async () => {
      vi.useFakeTimers({
        now: new Date('2026-11-26T05:00:00.000Z'),
        toFake: ['Date'],
      });
      const { root, loaded, store, settle } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );
      await loaded();

      expect(said(root.querySelector('.wizard-foot app-save-status'))).toBe(
        'Saved at 10:42',
      );

      store().edit(setDetails({ title: 'Changed' }));
      await settle();

      expect(said(root.querySelector('.wizard-foot app-save-status'))).toBe(
        'Unsaved changes',
      );
    });

    it('shows a published survey with a new draft as Published with "Draft in progress", never as Draft', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/details`);
      await loaded(aPublishedDetail({ hasDraft: true }));

      expect(said(root.querySelector('.top app-status'))).toBe('Published');
      expect(said(root.querySelector('.top .standing .draft-note'))).toBe(
        'Draft in progress',
      );
    });

    it('offers "Preview as a reviewer" on the steps that edit, each saying which step it was opened from', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/questions`);
      await loaded();

      expect(control(root, 'Preview survey').getAttribute('href')).toBe(
        `/admin/surveys/${SURVEY}/preview?from=questions`,
      );
    });

    it('leaves the link to the preview on Review to the step itself, which has one', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/review`);
      await loaded();

      expect(allSaid(root, '.top .acts a')).toEqual([]);
    });

    it('draws no frame round the preview or the read-only page: they are pages of their own', async () => {
      const { root, loaded } = await open(`/admin/surveys/${SURVEY}/preview`);
      await loaded();

      expect(root.querySelector('.stub-page')).not.toBeNull();
      expect(
        root.querySelector('app-stepper, .wizard-foot, app-save-status'),
      ).toBeNull();
    });
  });

  describe('where an address leads once the survey is read', () => {
    it('the survey’s own address opens Details for a draft', async () => {
      const { loaded, path } = await open(`/admin/surveys/${SURVEY}`);
      await loaded();

      expect(path()).toBe(`/admin/surveys/${SURVEY}/details`);
    });

    it('a step’s address for a survey with no draft leads to its read-only page, and no step is drawn on the way', async () => {
      const { root, loaded, path } = await open(
        `/admin/surveys/${SURVEY}/sections`,
      );
      await loaded(aPublishedDetail());

      expect(path()).toBe(`/admin/surveys/${SURVEY}/overview`);
      expect(root.querySelector('.stub')).toBeNull();
      expect(root.querySelector('.stub-page')).not.toBeNull();
    });

    it('the address of Review for a draft with an empty section leads to Questions', async () => {
      const { loaded, path } = await open(`/admin/surveys/${SURVEY}/review`);
      const definition = aDefinition();
      await loaded(
        aDetail({
          definition: {
            ...definition,
            sections: [
              definition.sections[0],
              { ...definition.sections[1], questions: [] },
            ],
          },
        }),
      );

      expect(path()).toBe(`/admin/surveys/${SURVEY}/questions`);
    });
  });

  describe('moving between steps', () => {
    it('"Continue" with nothing changed moves on and saves nothing', async () => {
      const { loaded, press, path, saves } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );
      await loaded();

      await press('Continue to sections');

      expect(path()).toBe(`/admin/surveys/${SURVEY}/sections`);
      expect(saves).toEqual([]);
    });

    it('"Continue" with unsaved changes saves first, and both controls are busy meanwhile', async () => {
      const { root, loaded, store, press, path, saves, settle } = await open(
        `/admin/surveys/${SURVEY}/sections`,
      );
      await loaded();
      store().edit(changeSection(anId<SectionId>(1), { name: 'Renamed' }));

      await press('Continue to questions');

      expect(saves).toHaveLength(1);
      expect(path()).toBe(`/admin/surveys/${SURVEY}/sections`);
      expect(control(root, 'Save draft').getAttribute('aria-busy')).toBe(
        'true',
      );
      expect(
        control(root, 'Continue to questions').getAttribute('aria-busy'),
      ).toBe('true');

      saves[0].answer.next(answerOf());
      saves[0].answer.complete();
      await settle();

      expect(path()).toBe(`/admin/surveys/${SURVEY}/questions`);
    });

    it('a second press while the save is in flight sends nothing more', async () => {
      const { loaded, store, press, saves } = await open(
        `/admin/surveys/${SURVEY}/sections`,
      );
      await loaded();
      store().edit(changeSection(anId<SectionId>(1), { name: 'Renamed' }));

      await press('Continue to questions');
      await press('Continue to questions');
      await press('Save draft');

      expect(saves).toHaveLength(1);
    });

    it('keeps the person on a step that is not valid, and lists what is wrong in a summary that takes focus', async () => {
      const { root, loaded, store, press, path, saves } = await open(
        `/admin/surveys/${SURVEY}/sections`,
      );
      await loaded();
      store().edit(changeSection(anId<SectionId>(1), { name: '' }));

      await press('Continue to questions');

      expect(path()).toBe(`/admin/surveys/${SURVEY}/sections`);
      expect(saves).toEqual([]);
      expect(said(root.querySelector('app-error-summary .alert-title'))).toBe(
        'Fix 1 problem on this step.',
      );
      expect(allSaid(root, 'app-error-summary li')).toEqual([
        'Section 1: Enter a name for this section.',
      ]);
      expect(document.activeElement).toBe(
        root.querySelector('app-error-summary .alert-title'),
      );
    });

    it('a press on Review in the list of steps stops at the step that is not valid, and says why', async () => {
      const { root, loaded, path, settle } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );
      const definition = aDefinition();
      await loaded(
        aDetail({
          definition: {
            ...definition,
            sections: [
              definition.sections[0],
              { ...definition.sections[1], questions: [] },
            ],
          },
        }),
      );

      stepButton(root, 'Review')?.click();
      await settle();

      expect(path()).toBe(`/admin/surveys/${SURVEY}/questions`);
      expect(said(root.querySelector('app-error-summary .alert-title'))).toBe(
        'Fix 1 problem on this step to open Review.',
      );
      expect(allSaid(root, 'app-error-summary li')).toEqual([
        'In your words: Add at least one question to this section.',
      ]);
    });

    it('going back is a plain link: nothing is checked and nothing is saved', async () => {
      const { root, loaded, store, press, path, saves } = await open(
        `/admin/surveys/${SURVEY}/questions`,
      );
      await loaded();
      store().edit(addQuestion(anId<SectionId>(1), 'new-q'));

      await press('Back to sections');

      expect(path()).toBe(`/admin/surveys/${SURVEY}/sections`);
      expect(saves).toEqual([]);
      expect(store().draft().sections[0].questions).toHaveLength(3);
      expect(root.querySelector('app-error-summary .alert-title')).toBeNull();
    });
  });

  describe('saving', () => {
    it('a save that had no answer says so in an alert, keeps the content and marks it not saved', async () => {
      const { root, loaded, store, press, saves, settle } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );
      await loaded();
      store().edit(setDetails({ title: 'Changed' }));

      await press('Save draft');
      saves[0].answer.error(new NoAnswer());
      await settle();

      expect(allSaid(root, '.wizard-foot [role="alert"] p')).toEqual([
        'Orbit 360 could not be reached, so the draft was not saved.',
        'Check your connection and try again.',
      ]);
      expect(said(root.querySelector('.wizard-foot app-save-status .save-state'))).toBe(
        'Not saved',
      );
      expect(store().draft().title).toBe('Changed');
    });

    it('"Save draft" with something wrong on another step sends nothing and leads to that step', async () => {
      const { root, loaded, store, press, saves, path, settle } = await open(
        `/admin/surveys/${SURVEY}/questions`,
      );
      await loaded();
      store().edit(addQuestion(anId<SectionId>(1), 'new-q'));
      await press('Back to sections');

      await press('Save draft');

      expect(saves).toEqual([]);
      expect(allSaid(root, '.wizard-foot [role="alert"] p')).toEqual([
        'The draft was not saved.',
        'Fix the fields marked.',
      ]);
      expect(allSaid(root, '.wizard-foot [role="alert"] li')).toEqual([
        'Questions: 1 question needs attention',
      ]);

      control(root, 'Questions: 1 question needs attention').click();
      await settle();
      expect(path()).toBe(`/admin/surveys/${SURVEY}/questions`);
    });

    it('lists what the server found wrong with a save in the server’s words, each with its place', async () => {
      const { root, loaded, store, press, saves, settle } = await open(
        `/admin/surveys/${SURVEY}/details`,
      );
      await loaded();
      store().edit(setDetails({ title: 'Changed' }));

      await press('Save draft');
      saves[0].answer.error(
        new ApiFailure(
          400,
          'VALIDATION_FAILED',
          'Not valid.',
          {
            fields: [
              {
                path: 'sections.1.questions.0.category',
                message: 'A category is at most 100 characters.',
              },
            ],
          },
          'req-3',
        ),
      );
      await settle();

      expect(allSaid(root, '.wizard-foot [role="alert"] li')).toEqual([
        'Section 2, question 1: A category is at most 100 characters.',
      ]);
    });
  });

  describe('a new survey', () => {
    it('says that a survey is being created, with nothing asked of the server', async () => {
      const { root, reads } = await open('/admin/surveys/new/details');

      expect(said(root.querySelector('.top .survey-title'))).toBe('New survey');
      expect(said(root.querySelector('.top .standing'))).toBe(
        'Not created yet',
      );
      expect(said(root.querySelector('.wizard-foot app-save-status'))).toBe(
        'Nothing to save yet',
      );
      expect(reads).toEqual([]);
    });

    it('the first save changes the address to the survey’s own, on the step moved to, and keeps the same store', async () => {
      const { store, press, creates, path, settle, root } = await open(
        '/admin/surveys/new/details',
      );
      const before = store();
      before.edit(setDetails({ title: 'Team 360' }));
      await settle();

      await press('Continue to sections');

      expect(creates.map((create) => create.request)).toEqual([
        {
          title: 'Team 360',
          description: null,
          displayMode: 'SEQUENTIAL',
        },
      ]);
      const created = anId<SurveyId>(77);
      creates[0].answer.next(
        aDetail({
          id: created,
          editCounter: 1,
          definition: aDefinition({
            title: 'Team 360',
            description: null,
            sections: [],
          }),
        }),
      );
      creates[0].answer.complete();
      await settle();

      expect(path()).toBe(`/admin/surveys/${created}/sections`);
      expect(store()).toBe(before);
      expect(store().draft().title).toBe('Team 360');
      expect(said(root.querySelector('.top app-status'))).toBe('Draft');
    });

    it('with no title "Continue" keeps the person on Details and creates nothing', async () => {
      const { press, creates, path } = await open('/admin/surveys/new/details');

      await press('Continue to sections');

      expect(creates).toEqual([]);
      expect(path()).toBe('/admin/surveys/new/details');
    });

    it('"Save draft" on a new survey creates it and stays on Details, at the survey’s own address', async () => {
      const { store, press, creates, path, settle } = await open(
        '/admin/surveys/new/details',
      );
      store().edit(setDetails({ title: 'Team 360' }));
      await settle();

      await press('Save draft');
      const created = anId<SurveyId>(77);
      creates[0].answer.next(
        aDetail({
          id: created,
          editCounter: 1,
          definition: aDefinition({
            title: 'Team 360',
            description: null,
            sections: [],
          }),
        }),
      );
      creates[0].answer.complete();
      await settle();

      expect(path()).toBe(`/admin/surveys/${created}/details`);
    });
  });

  it('going to the preview and back keeps the store, with what was entered and not saved', async () => {
    const { harness, loaded, store, settle } = await open(
      `/admin/surveys/${SURVEY}/questions`,
    );
    await loaded();
    const before = store();
    before.edit(addQuestion(anId<SectionId>(1), 'new-q'));

    await harness.navigateByUrl(
      `/admin/surveys/${SURVEY}/preview?from=questions`,
    );
    await settle();
    await harness.navigateByUrl(`/admin/surveys/${SURVEY}/questions`);
    await settle();

    expect(store()).toBe(before);
    expect(
      store()
        .draft()
        .sections[0].questions.map((question) => question.key),
    ).toEqual([anId<QuestionId>(101), anId<QuestionId>(102), 'new-q']);
    expect(store().isDirty()).toBe(true);
  });

  it('leaving the workspace lets go of the survey, so that opening it again reads it afresh', async () => {
    const { harness, loaded, reads, settle } = await open(
      `/admin/surveys/${SURVEY}/details`,
    );
    await loaded();

    await harness.navigateByUrl('/admin/surveys');
    await harness.navigateByUrl(`/admin/surveys/${SURVEY}/details`);
    await settle();

    expect(reads).toHaveLength(2);
  });
});
