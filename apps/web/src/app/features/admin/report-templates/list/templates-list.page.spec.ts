import { REEL_REPORT_TEMPLATE_ID } from '@orbit360/contract';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { SurveyId, SurveySummary } from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../../dashboard/render.testing';
import { answer, fail, standInApi } from '../testing/api.stand-in';
import {
  STANDARD_SUMMARY,
  SURVEY_ID,
  aDetail,
  aSummary,
} from '../testing/templates.testing';
import { TemplatesListPage } from './templates-list.page';

const SURVEYS = {
  items: [{ id: SURVEY_ID, title: 'Team 360' } as SurveySummary],
  total: 1,
  page: 1,
  pageSize: 100,
  draftTotal: 0,
};

function open() {
  standInForModalDialogs();
  const { calls, provider } = standInApi();
  const fixture = render(TemplatesListPage, {}, [provider]);
  const root = fixture.nativeElement as HTMLElement;
  const button = (words: string) => {
    const found = Array.from(root.querySelectorAll('button')).find(
      (b) => said(b) === words,
    );
    if (!found) throw new Error(`no button "${words}"`);
    return found;
  };
  return { fixture, root, calls, button };
}

describe('TemplatesListPage', () => {
  it('marks the Reel read only too: it opens read only, as the standard does', async () => {
    const { fixture, root, calls } = open();
    answer(calls.list[0], {
      items: [
        aSummary({ id: REEL_REPORT_TEMPLATE_ID, name: 'Reel', hasDraft: false }),
        aSummary(),
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });
    await settle(fixture);

    const rows = allSaid(root, '.template');
    expect(rows[0]).toContain('Read only');
    expect(rows[1]).not.toContain('Read only');
  });

  it('lists each template with its scope, version, draft and bound cycles, the standard read only', async () => {
    const { fixture, root, calls } = open();
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();

    answer(calls.list[0], {
      items: [STANDARD_SUMMARY, aSummary({ boundCycleCount: 1 })],
      total: 2,
      page: 1,
      pageSize: 20,
    });
    await settle(fixture);

    const rows = allSaid(root, '.template');
    expect(rows[0]).toContain('Standard report');
    expect(rows[0]).toContain('For every survey');
    expect(rows[0]).toContain('Version 1');
    expect(rows[0]).toContain('Read only');
    expect(rows[0]).toContain('4 cycles');
    expect(rows[1]).toContain('Team 360 report');
    expect(rows[1]).toContain('Team 360');
    expect(rows[1]).toContain('No version yet');
    expect(rows[1]).toContain('Draft in progress');
    expect(rows[1]).toContain('1 cycle');
    expect(
      root
        .querySelector<HTMLAnchorElement>('.template a.open')
        ?.getAttribute('href'),
    ).toBe(`/admin/report-templates/${STANDARD_SUMMARY.id}`);
  });

  it('says there are no templates yet only from an answer that holds none', async () => {
    const { fixture, root, calls } = open();
    answer(calls.list[0], { items: [], total: 0, page: 1, pageSize: 20 });
    await settle(fixture);

    expect(said(root)).toContain('No report templates yet');
    expect(said(root)).toContain(
      'The standard report is used for every cycle.',
    );
  });

  it('says it could not read the list, with the reference, and tries again', async () => {
    const { fixture, root, calls, button } = open();
    fail(
      calls.list[0],
      new ApiFailure(500, 'INTERNAL_ERROR', 'x', undefined, 'req-3'),
    );
    await settle(fixture);

    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'req-3',
    );
    button('Try again').click();
    expect(calls.list).toHaveLength(2);
  });

  it('creates a template for a survey and opens its draft', async () => {
    const { fixture, root, calls, button } = open();
    answer(calls.list[0], {
      items: [STANDARD_SUMMARY],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    await settle(fixture);
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    button('New template').click();
    await settle(fixture);
    answer(calls.surveys[0], SURVEYS);
    await settle(fixture);

    const name = root.querySelector<HTMLInputElement>(
      'dialog input[name="name"]',
    );
    const survey = root.querySelector<HTMLSelectElement>(
      'dialog select[name="survey"]',
    );
    if (!name || !survey) throw new Error('no form');
    name.value = 'Team 360 report';
    name.dispatchEvent(new Event('input'));
    survey.value = SURVEY_ID;
    survey.dispatchEvent(new Event('change'));
    await settle(fixture);
    button('Create template').click();

    expect(calls.create[0].request).toEqual({
      name: 'Team 360 report',
      description: null,
      surveyId: SURVEY_ID as SurveyId,
      copyFromVersionId: null,
      startFrom: 'REEL',
    });
    answer(calls.create[0], aDetail());
    await settle(fixture);
    expect(navigate).toHaveBeenCalledWith([
      '/admin/report-templates',
      aDetail().id,
    ]);
  });

  it('says beside the name that it is taken, and creates nothing', async () => {
    const { fixture, root, calls, button } = open();
    answer(calls.list[0], { items: [], total: 0, page: 1, pageSize: 20 });
    await settle(fixture);
    button('New template').click();
    await settle(fixture);
    answer(calls.surveys[0], SURVEYS);
    await settle(fixture);
    const name = root.querySelector<HTMLInputElement>(
      'dialog input[name="name"]',
    );
    if (!name) throw new Error('no name');
    name.value = 'team 360 report ';
    name.dispatchEvent(new Event('input'));
    const survey = root.querySelector<HTMLSelectElement>(
      'dialog select[name="survey"]',
    );
    if (!survey) throw new Error('no survey');
    survey.value = SURVEY_ID;
    survey.dispatchEvent(new Event('change'));
    await settle(fixture);
    button('Create template').click();
    fail(
      calls.create[0],
      new ApiFailure(409, 'REPORT_TEMPLATE_NAME_TAKEN', 'x', undefined, 'r'),
    );
    await settle(fixture);

    expect(said(root.querySelector('dialog .field-error'))).toBe(
      'Another report template has this name. Choose another.',
    );
  });

  it('asks for a name before it sends anything', async () => {
    const { fixture, root, calls, button } = open();
    answer(calls.list[0], { items: [], total: 0, page: 1, pageSize: 20 });
    await settle(fixture);
    button('New template').click();
    await settle(fixture);
    answer(calls.surveys[0], { ...SURVEYS, items: [] });
    await settle(fixture);
    button('Create template').click();
    await settle(fixture);

    expect(calls.create).toHaveLength(0);
    expect(allSaid(root, 'dialog .field-error')).toEqual([
      'Give the template a name.',
    ]);
  });

  it('creates a blank design for any survey', async () => {
    const { fixture, root, calls, button } = open();
    answer(calls.list[0], { items: [], total: 0, page: 1, pageSize: 20 });
    await settle(fixture);
    button('New template').click();
    await settle(fixture);
    answer(calls.surveys[0], SURVEYS);
    await settle(fixture);
    const name = root.querySelector<HTMLInputElement>(
      'dialog input[name="name"]',
    );
    const blank = root.querySelector<HTMLInputElement>(
      'dialog input[name="startFrom"][value="BLANK"]',
    );
    if (!name || !blank) throw new Error('no form');
    name.value = 'Mine';
    name.dispatchEvent(new Event('input'));
    blank.dispatchEvent(new Event('change'));
    await settle(fixture);
    button('Create template').click();

    expect(calls.create[0].request).toEqual({
      name: 'Mine',
      description: null,
      surveyId: null,
      copyFromVersionId: null,
      startFrom: 'BLANK',
    });
  });
});
