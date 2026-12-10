import type {
  SurveyListPage as SurveyListAnswer,
  SurveyListRequest,
  SurveySummary,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { SurveyApi } from '../survey-api.service';
import { allSaid, control, render, said, type } from '../testing/render.testing';
import { aSummary } from '../testing/survey.testing';
import { SurveyListPage } from './survey-list.page';

function open() {
  const reads: {
    request: SurveyListRequest;
    answer: Subject<SurveyListAnswer>;
  }[] = [];
  const api = {
    list: (request: SurveyListRequest) => {
      const answer = new Subject<SurveyListAnswer>();
      reads.push({ request, answer });
      return answer;
    },
  };
  const fixture = render(SurveyListPage, {}, [
    { provide: SurveyApi, useValue: api },
  ]);
  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    reads,
    answer(
      items: readonly SurveySummary[],
      extra: Partial<SurveyListAnswer> = {},
    ) {
      reads.at(-1)?.answer.next({
        items,
        total: items.length,
        page: reads.at(-1)?.request.page ?? 1,
        pageSize: 20,
        draftTotal: items.filter((item) => item.status === 'DRAFT').length,
        ...extra,
      });
      fixture.detectChanges();
    },
    fail(error: unknown) {
      reads.at(-1)?.answer.error(error);
      fixture.detectChanges();
    },
    rows: () => Array.from(root.querySelectorAll('.surveys li.survey:not(.placeholder)')),
  };
}

/** A filter chip, by the word it starts with (its count follows). */
const chip = (root: HTMLElement, word: string): HTMLButtonElement => {
  const found = Array.from(
    root.querySelectorAll<HTMLButtonElement>('.chips .fchip'),
  ).find((button) => said(button).startsWith(word));
  if (!found) throw new Error(`no chip says "${word}"`);
  return found;
};

const twenty = () =>
  Array.from({ length: 20 }, (_, index) => aSummary(index + 1));
const published = (n: number, extra: Partial<SurveySummary> = {}) =>
  aSummary(n, {
    status: 'PUBLISHED',
    hasDraft: false,
    latestVersionNumber: 2,
    ...extra,
  });

describe('SurveyListPage', () => {
  afterEach(() => document.body.replaceChildren());

  describe('while the surveys are read', () => {
    it('shows the title, placeholder cards reported as busy, and no count', () => {
      const { root, reads } = open();

      expect(said(root.querySelector('h1'))).toBe('Surveys');
      expect(reads.map((read) => read.request)).toEqual([
        { page: 1, pageSize: 20 },
      ]);
      expect(
        root.querySelector('.surveys[aria-busy="true"] .skel'),
      ).not.toBeNull();
      expect(root.querySelector('.lede')).toBeNull();
    });

    it('never says that there are no surveys', () => {
      const { root } = open();

      expect(said(root)).not.toContain('No surveys yet');
    });
  });

  describe('the list', () => {
    it('opens with the plain title and the line that counts the surveys and the drafts among them', () => {
      const { root, answer } = open();

      answer([aSummary(1), aSummary(2), published(3)], {
        total: 7,
        draftTotal: 2,
      });

      expect(said(root.querySelector('h1'))).toBe('Surveys');
      expect(said(root.querySelector('.lede'))).toBe(
        '7 surveys, 2 drafts',
      );
    });

    it('shows each survey’s title, state, latest version, sections, questions, who changed it and when, in the order sent', () => {
      const { answer, rows } = open();

      answer([
        published(1, {
          title: 'Year-end 360 survey',
          sectionCount: 6,
          questionCount: 42,
        }),
        aSummary(2, { title: 'Pulse check' }),
      ]);

      expect(said(rows()[0].querySelector('h3 a'))).toBe('Year-end 360 survey');
      expect(said(rows()[0].querySelector('app-status'))).toBe('Published');
      expect(allSaid(rows()[0], '.fact').slice(0, 3)).toEqual([
        'Version 2',
        '6 sections',
        '42 questions',
      ]);
      expect(said(rows()[0].querySelector('.fact.changed > span'))).toBe(
        `Changed by ${aSummary(1).updatedBy.displayName} on 26 Nov 2026`,
      );
      expect(said(rows()[0].querySelector('a.preview'))).toBe(
        'Preview Year-end 360 survey',
      );
      expect(said(rows()[1].querySelector('h3 a'))).toBe('Pulse check');
      expect(said(rows()[1].querySelector('app-status'))).toBe('Draft');
      expect(rows()[1].querySelector('.fact.version')).toBeNull();
    });

    it('draws each survey as a card with its state as a pill of icon and word', () => {
      const { root, answer } = open();

      answer([
        aSummary(1),
        published(2),
        aSummary(3, {
          status: 'ARCHIVED',
          hasDraft: false,
          latestVersionNumber: 1,
        }),
      ]);

      expect(root.querySelectorAll('li.survey.card')).toHaveLength(3);
      expect(allSaid(root, '.surveys app-status')).toEqual([
        'Draft',
        'Published',
        'Archived',
      ]);
      expect(root.querySelectorAll('.surveys app-status svg')).toHaveLength(3);
    });

    it('shows a published survey with a new draft as Published with "Draft in progress" beneath, never as Draft', () => {
      const { answer, rows } = open();

      answer([published(1, { hasDraft: true })]);

      expect(said(rows()[0].querySelector('app-status'))).toBe('Published');
      expect(said(rows()[0].querySelector('app-status + .draft-note'))).toBe(
        'Draft in progress',
      );
    });

    it('counts the chips from the list’s own answer: all, drafts, and the published rest', () => {
      const { root, answer } = open();

      answer([aSummary(1), published(2)], { total: 7, draftTotal: 2 });

      expect(allSaid(root, '.chips .fchip')).toEqual([
        'All 7',
        'Draft 2',
        'Published 5',
        'Archived',
      ]);
      expect(
        root.querySelector('.chips [aria-pressed="true"]')?.textContent,
      ).toContain('All');
    });
  });

  describe('narrowing the list on the server', () => {
    it('a chip asks for the surveys in that state, from the first page', () => {
      const { root, reads, answer } = open();
      answer([aSummary(1)], { total: 1 });

      chip(root, 'Archived').click();

      expect(reads.at(-1)?.request).toEqual({
        page: 1,
        pageSize: 20,
        status: 'ARCHIVED',
      });
    });

    it('the search asks for titles that hold the words once typing rests', () => {
      vi.useFakeTimers();
      try {
        const { root, reads, answer } = open();
        answer([aSummary(1)]);
        const box = root.querySelector('app-search-field input') as HTMLInputElement;

        type(box, 'pulse');
        expect(reads).toHaveLength(1);
        vi.advanceTimersByTime(300);

        expect(reads.at(-1)?.request).toEqual({
          page: 1,
          pageSize: 20,
          search: 'pulse',
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it('none match: says so, never that there are no surveys, and offers to clear the filters', () => {
      const { root, reads, answer } = open();
      answer([aSummary(1)]);
      chip(root, 'Draft').click();

      answer([]);

      expect(said(root)).not.toContain('No surveys yet');
      expect(said(root.querySelector('app-empty-state .empty-title'))).toBe(
        'No matches',
      );
      control(root, 'Clear the filters').click();
      expect(reads.at(-1)?.request).toEqual({ page: 1, pageSize: 20 });
    });
  });

  describe('what a row offers', () => {
    it('the title opens a survey that has a draft in the wizard, and one that has none read-only', () => {
      const { answer, rows } = open();

      answer([aSummary(1), published(2), published(3, { hasDraft: true })]);

      const address = (row: Element) =>
        row.querySelector('h3 a')?.getAttribute('href');
      expect(address(rows()[0])).toBe(
        `/admin/surveys/${aSummary(1).id}/details`,
      );
      expect(address(rows()[1])).toBe(
        `/admin/surveys/${aSummary(2).id}/overview`,
      );
      expect(address(rows()[2])).toBe(
        `/admin/surveys/${aSummary(3).id}/details`,
      );
    });

    it('"Preview" is a link to the preview page, named for its survey, that says it came from the list', () => {
      const { answer, rows } = open();

      answer([aSummary(1, { title: 'Pulse check' })]);

      const preview = rows()[0].querySelector('a.preview');
      expect(said(preview)).toBe('Preview Pulse check');
      expect(preview?.getAttribute('href')).toBe(
        `/admin/surveys/${aSummary(1).id}/preview?from=list`,
      );
    });

    it('offers no publishing and no deleting from the list', () => {
      const { root, answer } = open();

      answer([aSummary(1), published(2), published(3, { hasDraft: true })]);

      expect(
        allSaid(root, 'a, button').filter((words) =>
          /^(Publish(?!ed)|Delete)/.test(words),
        ),
      ).toEqual([]);
      expect(root.querySelectorAll('.surveys button')).toHaveLength(0);
    });

    it('"New survey" leads to the wizard for a survey not yet created', () => {
      const { root, answer } = open();

      answer([aSummary(1)]);

      expect(control(root, 'New survey').getAttribute('href')).toBe(
        '/admin/surveys/new/details',
      );
    });
  });

  describe('paging by the server, 20 to a page', () => {
    it('25 surveys: the first 20 with the total, and the next page shows the remaining 5', () => {
      const { root, reads, answer, rows } = open();

      answer(twenty(), { total: 25, draftTotal: 25 });

      expect(rows()).toHaveLength(20);
      expect(said(root.querySelector('.tbl-count'))).toBe('Showing 20 of 25');
      expect(said(root.querySelector('.tbl-page'))).toBe('Page 1 of 2');

      control(root, 'Next page').click();

      expect(reads.at(-1)?.request).toEqual({ page: 2, pageSize: 20 });
      answer(
        Array.from({ length: 5 }, (_, index) => aSummary(index + 21)),
        { total: 25, draftTotal: 25, page: 2 },
      );
      expect(rows()).toHaveLength(5);
      expect(said(root.querySelector('.tbl-count'))).toBe('Showing 5 of 25');
      expect(said(root.querySelector('.tbl-page'))).toBe('Page 2 of 2');
    });

    it('offers no pages where one page holds every survey', () => {
      const { root, answer } = open();

      answer([aSummary(1)]);

      expect(root.querySelector('.tbl-pages')).toBeNull();
    });
  });

  describe('no surveys', () => {
    it('says that there are no surveys yet and what a survey is, and offers to create one', () => {
      const { root, answer } = open();

      answer([]);

      expect(allSaid(root, 'app-empty-state p')).toEqual([
        'No surveys yet',
        'A survey is the set of questions a cycle asks.',
      ]);
      expect(control(root, 'New survey').getAttribute('href')).toBe(
        '/admin/surveys/new/details',
      );
      expect(root.querySelectorAll('a.btn.go')).toHaveLength(1);
      expect(root.querySelector('.surveys')).toBeNull();
      expect(root.querySelector('.lede')).toBeNull();
    });
  });

  describe('the list cannot be loaded', () => {
    it('says that the surveys could not be loaded, with the reference, and never that there are none', () => {
      const { root, fail } = open();

      fail(
        new ApiFailure(500, 'INTERNAL_ERROR', 'Broken.', undefined, 'req-42'),
      );

      expect(allSaid(root, '[role="alert"] p')).toEqual([
        'The surveys could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-42.',
      ]);
      expect(said(root)).not.toContain('No surveys yet');
      expect(root.querySelector('.surveys')).toBeNull();
    });

    it('"Try again" reads the same page again', () => {
      const { root, reads, fail, answer, rows } = open();
      fail(
        new ApiFailure(
          503,
          'SERVICE_UNAVAILABLE',
          'Stopping.',
          undefined,
          'req-43',
        ),
      );

      control(root, 'Try again').click();

      expect(reads.map((read) => read.request)).toEqual([
        { page: 1, pageSize: 20 },
        { page: 1, pageSize: 20 },
      ]);
      answer([aSummary(1)]);
      expect(rows()).toHaveLength(1);
      expect(root.querySelector('[role="alert"]')).toBeNull();
    });
  });
});
