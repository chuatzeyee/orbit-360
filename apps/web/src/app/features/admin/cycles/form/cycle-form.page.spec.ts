import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Router } from '@angular/router';
import type {
  IsoDateTime,
  OfferedSurveyVersionSummary,
  SurveyVersionId,
} from '@orbit360/contract';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  CYCLE,
  VERSION,
  aCycle,
  aRefusal,
  allSaid,
  control,
  said,
  visit,
} from '../cycle.testing';
import { CoachAdminApi } from '../../../../core/coach/coach-admin.api';
import { CyclesApi } from '../cycles.api';
import { SurveyVersionsApi } from '../../surveys/survey-versions.api';
import { CycleFormPage } from './cycle-form.page';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class Elsewhere {}

const ROUTES = [
  { path: 'admin/cycles/new', component: CycleFormPage },
  { path: 'admin/cycles/:cycleId', component: Elsewhere },
  { path: 'admin/cycles', component: Elsewhere },
  { path: 'admin/surveys', component: Elsewhere },
];

const version = (
  id: string,
  title: string,
  versionNumber: number,
  publishedAt: string,
): OfferedSurveyVersionSummary => ({
  id: id as SurveyVersionId,
  title,
  versionNumber,
  publishedAt: publishedAt as IsoDateTime,
});

const OFFERED = [
  version(VERSION, 'Team 360', 2, '2026-11-20T01:30:00.000Z'),
  version(
    '20000000-0000-4000-8000-000000000002',
    'Team 360',
    1,
    '2026-06-02T03:00:00.000Z',
  ),
  version(
    '20000000-0000-4000-8000-000000000003',
    'Engineering 360',
    1,
    '2026-10-05T03:00:00.000Z',
  ),
];

async function open(
  versions: Observable<unknown> = of(OFFERED),
  coach: Observable<unknown> = throwError(() => aRefusal('FORBIDDEN', undefined, 403)),
) {
  const api = { create: vi.fn((): Observable<unknown> => of(aCycle())) };
  const surveys = { onOffer: vi.fn(() => versions) };
  const view = await visit('/admin/cycles/new', ROUTES, [
    { provide: CyclesApi, useValue: api },
    { provide: SurveyVersionsApi, useValue: surveys },
    { provide: CoachAdminApi, useValue: { settings: () => coach } },
  ]);
  const input = (name: string) =>
    view.page.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const type = (name: string, value: string) => {
    const element = input(name);
    element.value = value;
    element.dispatchEvent(
      new Event(element.tagName === 'SELECT' ? 'change' : 'input'),
    );
  };
  const fill = () => {
    type('name', '2026 year-end review');
    type('surveyVersionId', VERSION);
    type('startDate', '2026-12-01');
    type('endDate', '2026-12-18');
    type('purpose', 'DEVELOPMENT');
  };
  const save = async () => {
    view.page
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await view.settle();
  };
  return { ...view, api, surveys, input, type, fill, save };
}

describe('CycleFormPage, creating', () => {
  describe('the AI coach', () => {
    const settings = (over: object = {}) =>
      of({ available: true, allowed: true, on: true, supportContact: 'People team', editCounter: 1, ...over });

    it.each([
      ['the caller may not read the switch', undefined],
      ['the organisation has it off', settings({ on: false })],
      ['the operator has withdrawn it', settings({ available: false })],
    ])('has no box where %s, and a cycle is created without a word of it', async (_name, coach) => {
      const { page, api, fill, save } = await open(of(OFFERED), coach);
      expect(page.querySelector('[name="coach"]')).toBeNull();
      fill();
      await save();
      expect(api.create.mock.calls[0]).not.toEqual([expect.objectContaining({ coach: expect.anything() })]);
    });

    it('offers the box where the organisation has it on, unticked, and sends it when ticked', async () => {
      const { page, api, fill, save, input, settle } = await open(of(OFFERED), settings());
      expect(input('coach').checked).toBe(false);
      expect(said(input('coach').closest('label'))).toContain('AI coach for readers');
      fill();
      input('coach').checked = true;
      input('coach').dispatchEvent(new Event('change'));
      await settle();
      await save();
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ coach: true }));
      expect(page.querySelector('.field-error')).toBeNull();
    });
  });

  it("lists each version on offer by the survey's title, its number and the date it was published", async () => {
    const { page } = await open();

    expect(said(page.querySelector('h1'))).toBe('Create cycle');
    expect(allSaid(page, 'select[name="surveyVersionId"] option')).toEqual([
      'Choose a survey version',
      'Team 360, version 2, published 20 Nov 2026',
      'Team 360, version 1, published 2 Jun 2026',
      'Engineering 360, version 1, published 5 Oct 2026',
    ]);
  });

  it('with no version on offer draws no form, says a survey must be published first and links to Surveys', async () => {
    const { page } = await open(of([]));

    expect(said(page.querySelector('app-empty-state .item'))).toBe(
      'No published survey',
    );
    expect(control(page, 'Go to surveys').getAttribute('href')).toBe(
      '/admin/surveys',
    );
    expect(page.querySelector('input, select, textarea, button')).toBeNull();
  });

  it('draws no form while the versions load, and offers "Try again" when they cannot be read', async () => {
    const loading = await open(new Subject());
    expect(loading.page.querySelector('app-skeleton')).not.toBeNull();
    expect(loading.page.querySelector('input, select, button')).toBeNull();

    const failed = await open(
      throwError(() => aRefusal('INTERNAL_ERROR', undefined, 500)),
    );
    expect(said(failed.page.querySelector('.alert-title'))).toBe(
      'Surveys could not be loaded.',
    );
    expect(failed.page.querySelector('input, select')).toBeNull();

    failed.surveys.onOffer.mockReturnValue(of(OFFERED));
    control(failed.page, 'Try again').click();
    await failed.settle();
    expect(
      failed.page.querySelector('select[name="surveyVersionId"]'),
    ).not.toBeNull();
  });

  it('gives every control a label of its own', async () => {
    const { page } = await open();

    const controls = Array.from(
      page.querySelectorAll<HTMLElement>(
        'input:not([type="checkbox"]), select, textarea',
      ),
    );
    const labels = controls.map((element) =>
      said(page.querySelector(`label[for="${element.id}"]`)),
    );
    expect(labels).toEqual([
      'Name',
      'Description (optional)',
      'Survey version',
      'Start date',
      'End date',
      'Purpose',
      'Minimum',
    ]);
    expect(said(page.querySelector('.a .rule'))).toContain('once 3 or more');
  });

  it("sends what was entered, the dates as the strings typed, and opens the new cycle's page", async () => {
    const { api, fill, save, harness } = await open();

    fill();
    await save();

    expect(api.create).toHaveBeenCalledWith({
      name: '2026 year-end review',
      surveyVersionId: VERSION,
      startDate: '2026-12-01',
      endDate: '2026-12-18',
      raterGroups: ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'],
      minimum: 3,
      purpose: 'DEVELOPMENT',
    });
    expect(harness.fixture.debugElement.injector.get(Router).url).toBe(
      `/admin/cycles/${CYCLE}`,
    );
  });

  it('shows what is wrong beside each field and in the summary, sends nothing, and keeps what was entered', async () => {
    const { page, api, fill, type, save, input } = await open();

    fill();
    type('endDate', '2026-12-01');
    await save();

    expect(api.create).not.toHaveBeenCalled();
    const end = input('endDate');
    expect(end.getAttribute('aria-invalid')).toBe('true');
    expect(
      said(
        page.querySelector(
          `#${end.getAttribute('aria-describedby')?.split(' ')[0]}`,
        ),
      ),
    ).toBe('Enter an end date after the start date.');
    expect(said(page.querySelector('app-error-summary .alert-title'))).toBe(
      'Fix 1 field, then save again.',
    );
    const link = page.querySelector<HTMLAnchorElement>('app-error-summary a');
    expect(said(link)).toBe('Enter an end date after the start date.');
    expect(link?.getAttribute('href')).toContain(`#${end.id}`);
    expect(input('name').value).toBe('2026 year-end review');
    expect(end.value).toBe('2026-12-01');
  });

  it('a save the server refuses shows each of its messages beside its field and keeps every value', async () => {
    const { page, api, fill, save, input } = await open();
    api.create.mockReturnValue(
      throwError(() =>
        aRefusal(
          'VALIDATION_FAILED',
          {
            fields: [
              {
                path: 'endDate',
                message: 'The end date must be later than the start date.',
              },
            ],
          },
          400,
        ),
      ),
    );

    fill();
    await save();

    expect(allSaid(page, '.field-error')).toEqual([
      'The end date must be later than the start date.',
    ]);
    expect(allSaid(page, 'app-error-summary a')).toEqual([
      'The end date must be later than the start date.',
    ]);
    expect(input('name').value).toBe('2026 year-end review');
    expect(input('surveyVersionId').value).toBe(VERSION);
    expect(
      page.querySelector('button[type="submit"]')?.getAttribute('aria-busy'),
    ).toBeNull();
  });

  it('a name that is taken is said beside the name', async () => {
    const { page, api, fill, save, input } = await open();
    api.create.mockReturnValue(throwError(() => aRefusal('CYCLE_NAME_TAKEN')));

    fill();
    await save();

    const name = input('name');
    expect(
      said(
        page.querySelector(
          `#${name.getAttribute('aria-describedby')?.split(' ')[0]}`,
        ),
      ),
    ).toBe('A cycle with this name already exists. Choose another name.');
  });

  it('a version that is no longer on offer is said beside the selector, and the offer is read again', async () => {
    const { page, api, surveys, fill, save, input } = await open();
    api.create.mockReturnValue(
      throwError(() =>
        aRefusal(
          'CYCLE_SURVEY_VERSION_NOT_AVAILABLE',
          { reason: 'VERSION_WITHDRAWN' },
          400,
        ),
      ),
    );

    fill();
    await save();

    expect(allSaid(page, '.field-error')).toEqual([
      'This version is no longer offered for new cycles. Choose another version.',
    ]);
    expect(surveys.onOffer).toHaveBeenCalledTimes(2);
    expect(input('name').value).toBe('2026 year-end review');
  });

  it('a save refused because the session has ended shows nothing and keeps everything', async () => {
    const { page, api, fill, save, input } = await open();
    api.create.mockReturnValue(
      throwError(() => aRefusal('UNAUTHENTICATED', undefined, 401)),
    );

    fill();
    await save();

    expect(page.querySelector('.alert, .field-error')).toBeNull();
    expect(input('name').value).toBe('2026 year-end review');

    // Signed in again in the dialog, the same button sends the same values.
    api.create.mockReturnValue(of(aCycle()));
    await save();
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(api.create.mock.calls[1]).toEqual(api.create.mock.calls[0]);
  });

  it('an unexpected failure says what happened, with its reference, beside the save', async () => {
    const { page, api, fill, save } = await open();
    api.create.mockReturnValue(
      throwError(
        () => new ApiFailure(500, 'INTERNAL_ERROR', 'x', undefined, 'req-9'),
      ),
    );

    fill();
    await save();

    expect(allSaid(page, '[role="alert"] p')).toEqual([
      'The cycle could not be saved.',
      'Try again. If it keeps happening, quote this reference: req-9.',
    ]);
  });

  it('a second press while the save is in flight sends nothing more', async () => {
    const { page, api, fill, save } = await open();
    api.create.mockReturnValue(new Subject());

    fill();
    await save();
    await save();

    expect(api.create).toHaveBeenCalledTimes(1);
    expect(
      page.querySelector('button[type="submit"]')?.getAttribute('aria-busy'),
    ).toBe('true');
  });
});
