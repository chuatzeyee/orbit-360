import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import type { QuestionId, SectionId, SurveyDetail } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { SessionService } from '../../../core/auth';
import { changeSection, removeQuestion, setDetails } from './draft/draft-edits';
import { placeFor, stepGuard } from './step.guard';
import { SurveyApi } from './survey-api.service';
import { SurveyDraftStore } from './survey-draft.store';
import {
  SURVEY,
  aDetail,
  aPublishedDetail,
  anId,
} from './testing/survey.testing';

function setUp() {
  const reads: Subject<SurveyDetail>[] = [];
  const api = {
    get: () => {
      reads.push(new Subject<SurveyDetail>());
      return reads[reads.length - 1];
    },
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      SurveyDraftStore,
      { provide: SurveyApi, useValue: api },
      {
        provide: SessionService,
        useValue: { person: signal(null), lastSavedAt: signal(null) },
      },
    ],
  });
  const store = TestBed.inject(SurveyDraftStore);
  /** What the guard answers for an address beneath the survey: true, or where it leads instead. */
  const asked = (path: string, surveyId: string = SURVEY) => {
    const route = {
      routeConfig: { path },
      parent: { paramMap: convertToParamMap({ surveyId }) },
    } as unknown as ActivatedRouteSnapshot;
    const answer = TestBed.runInInjectionContext(() =>
      stepGuard(route, {} as RouterStateSnapshot),
    );
    return answer instanceof UrlTree ? answer.toString() : answer;
  };
  return {
    store,
    asked,
    opened(detail: SurveyDetail = aDetail()) {
      store.open(detail.id);
      reads.at(-1)?.next(detail);
      return store;
    },
  };
}

describe('stepGuard: a step opens only when the survey has a draft and every earlier step is valid', () => {
  it('opens every step of a complete draft, and the preview', () => {
    const { asked, opened } = setUp();
    opened();

    expect(
      ['details', 'sections', 'questions', 'review', 'preview'].map((path) =>
        asked(path),
      ),
    ).toEqual([true, true, true, true, true]);
  });

  it('does not open the Questions step while a section has no name: it leads to Sections', () => {
    const { asked, opened } = setUp();
    opened().edit(changeSection(anId<SectionId>(1), { name: '' }));

    expect(asked('questions')).toBe(`/admin/surveys/${SURVEY}/sections`);
    expect(asked('review')).toBe(`/admin/surveys/${SURVEY}/sections`);
    expect(asked('sections')).toBe(true);
  });

  it('does not open a later step while the title is needed: it leads to Details', () => {
    const { asked, opened } = setUp();
    opened().edit(setDetails({ title: ' ' }));

    expect(asked('sections')).toBe(`/admin/surveys/${SURVEY}/details`);
  });

  it('does not open Review while a section has no question: it leads to Questions', () => {
    const { asked, opened } = setUp();
    opened().edit(removeQuestion(anId<QuestionId>(201)));

    expect(asked('review')).toBe(`/admin/surveys/${SURVEY}/questions`);
    expect(asked('questions')).toBe(true);
  });

  it('a step’s address for a survey with no draft leads to its read-only page', () => {
    const { asked, opened } = setUp();
    opened(aPublishedDetail());

    expect(asked('details')).toBe(`/admin/surveys/${SURVEY}/overview`);
    expect(asked('review')).toBe(`/admin/surveys/${SURVEY}/overview`);
    expect(asked('overview')).toBe(true);
    expect(asked('preview')).toBe(true);
  });

  it('the survey’s own address leads to Details where it has a draft, and to the read-only page where it has none', () => {
    const draft = setUp();
    draft.opened();
    expect(draft.asked('')).toBe(`/admin/surveys/${SURVEY}/details`);
    expect(draft.asked('overview')).toBe(`/admin/surveys/${SURVEY}/details`);

    TestBed.resetTestingModule();
    const published = setUp();
    published.opened(aPublishedDetail());
    expect(published.asked('')).toBe(`/admin/surveys/${SURVEY}/overview`);
  });

  it('a survey not yet created opens on Details and on nothing later, whatever has been typed', () => {
    const { store, asked } = setUp();
    store.open('new');
    store.edit(setDetails({ title: 'Team 360' }));

    expect(asked('details', 'new')).toBe(true);
    expect(asked('sections', 'new')).toBe('/admin/surveys/new/details');
    expect(asked('', 'new')).toBe('/admin/surveys/new/details');
  });

  it('decides nothing while the survey is still being read: the workspace shows its loading state', () => {
    const { store, asked } = setUp();
    store.open(SURVEY);

    expect(asked('review')).toBe(true);
  });

  it('placeFor keeps an address it does not know on Details', () => {
    const { opened } = setUp();

    expect(placeFor('anything', opened())).toBe('details');
  });
});
