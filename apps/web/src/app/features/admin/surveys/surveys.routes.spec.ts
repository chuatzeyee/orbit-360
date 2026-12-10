import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  SurveyDetail,
  SurveyId,
  SurveyListPage,
} from '@orbit360/contract';
import { Subject, of } from 'rxjs';
import { SessionService } from '../../../core/auth';
import { aPicturesApi } from './images/survey-images.testing';
import { SurveyApi } from './survey-api.service';
import { SURVEY_ROUTES } from './surveys.routes';
import { control, said, type } from './testing/render.testing';
import {
  SURVEY,
  aDefinition,
  aDetail,
  aPublishedDetail,
  aSummary,
  anId,
} from './testing/survey.testing';

async function open(address: string, detail: SurveyDetail = aDetail()) {
  const creates: Subject<SurveyDetail>[] = [];
  const page: SurveyListPage = {
    items: [aSummary(1)],
    total: 1,
    page: 1,
    pageSize: 20,
    draftTotal: 1,
  };
  const api = {
    list: () => of(page),
    get: () => of(detail),
    create: () => {
      creates.push(new Subject<SurveyDetail>());
      return creates[creates.length - 1];
    },
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'admin/surveys', children: SURVEY_ROUTES }],
        withComponentInputBinding(),
      ),
      { provide: SurveyApi, useValue: api },
      {
        provide: SessionService,
        useValue: { person: signal(null), lastSavedAt: signal(null) },
      },
      // The read-only page's picture editors read no pictures over the network.
      aPicturesApi().provider,
    ],
  });
  const harness = await RouterTestingHarness.create();
  document.body.appendChild(harness.fixture.nativeElement as HTMLElement);
  const settle = async () => {
    for (let turn = 0; turn < 4; turn += 1) {
      await new Promise((resolve) => setTimeout(resolve));
      await harness.fixture.whenStable();
      harness.detectChanges();
    }
  };
  await harness.navigateByUrl(address);
  await settle();
  return {
    root: harness.fixture.nativeElement as HTMLElement,
    creates,
    settle,
    path: () => TestBed.inject(Router).url,
    title: () => TestBed.inject(Title).getTitle(),
  };
}

describe('the routes of survey authoring', () => {
  afterEach(() => document.body.replaceChildren());

  it('/admin/surveys is the list page, titled "Surveys"', async () => {
    const { root, title } = await open('/admin/surveys');

    expect(said(root.querySelector('h1'))).toBe('Surveys');
    expect(title()).toBe('Surveys');
  });

  it('each step has its own address and its plain name as its title', async () => {
    for (const [step, name] of [
      ['details', 'Details'],
      ['sections', 'Sections'],
      ['questions', 'Questions'],
      ['review', 'Review'],
    ]) {
      TestBed.resetTestingModule();
      const { root, title, path } = await open(
        `/admin/surveys/${SURVEY}/${step}`,
      );

      expect(path()).toBe(`/admin/surveys/${SURVEY}/${step}`);
      expect(said(root.querySelector('h1'))).toBe(name);
      expect(title()).toBe(name);
      expect(root.querySelectorAll('app-stepper')).toHaveLength(1);
    }
  });

  it('the survey’s own address opens Details for a draft and the read-only page for a survey with none', async () => {
    const draft = await open(`/admin/surveys/${SURVEY}`);
    expect(draft.path()).toBe(`/admin/surveys/${SURVEY}/details`);

    TestBed.resetTestingModule();
    const published = await open(
      `/admin/surveys/${SURVEY}`,
      aPublishedDetail(),
    );
    expect(published.path()).toBe(`/admin/surveys/${SURVEY}/overview`);
    expect(said(published.root.querySelector('h1'))).toBe(
      'Year-end 360 survey',
    );
    expect(published.root.querySelector('app-stepper')).toBeNull();
  });

  it('the preview is a page of its own, titled "Preview", and says where it was opened from', async () => {
    const { root, title } = await open(
      `/admin/surveys/${SURVEY}/preview?from=review`,
    );

    expect(said(root.querySelector('h1'))).toBe('Preview');
    expect(title()).toBe('Preview');
    expect(control(root, 'Back to review').getAttribute('href')).toBe(
      `/admin/surveys/${SURVEY}/review`,
    );
    expect(
      root.querySelector('app-stepper .sec-list .step-name')?.textContent,
    ).toBe('Working with others');
  });

  it('"new" and an identifier are the one route: the first save changes the address and nothing entered is lost', async () => {
    const { root, creates, settle, path } = await open('/admin/surveys/new');
    expect(path()).toBe('/admin/surveys/new/details');

    type(
      root.querySelector('[data-at="survey:title"] input') as HTMLInputElement,
      'Team 360',
    );
    type(
      root.querySelector(
        '[data-at="survey:description"] textarea',
      ) as HTMLTextAreaElement,
      'For team leads.',
    );
    control(root, 'Continue to sections').click();
    await settle();

    const created = anId<SurveyId>(77);
    creates[0].next(
      aDetail({
        id: created,
        editCounter: 1,
        definition: aDefinition({
          title: 'Team 360',
          description: 'For team leads.',
          sections: [],
        }),
      }),
    );
    creates[0].complete();
    await settle();

    expect(path()).toBe(`/admin/surveys/${created}/sections`);
    expect(said(root.querySelector('h1'))).toBe('Sections');
    expect(said(root.querySelector('.top .survey-title'))).toBe('Team 360');
    expect(creates).toHaveLength(1);
  });
});
