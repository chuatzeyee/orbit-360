import { NOTHING_KEPT } from '../../../../core/onboarding/onboarding-memory';
import { OnboardingService } from '../../../../core/onboarding/onboarding.service';
import {
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
} from '@orbit360/contract';
import type {
  CycleDetail,
  IsoDateTime,
  SmallGroupFinding,
} from '@orbit360/contract';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { NoAnswer } from '../../../../core/api/api-failure';
import {
  AISHA,
  BEN,
  CYCLE,
  PRIYA,
  aClosedCycle,
  aCompletion,
  aCycle,
  aReadiness,
  aRefusal,
  allSaid,
  anActiveCycle,
  control,
  dialogsOpenAndClose,
  openDialog,
  said,
  visit,
} from '../cycle.testing';
import { CyclesApi } from '../cycles.api';
import { CycleBindingApi } from './binding/cycle-binding.api';
import { CYCLE_ROUTES } from '../cycles.routes';

const ROUTES = [{ path: 'admin/cycles', children: CYCLE_ROUTES }];
const BY_PRIYA = { id: PRIYA.id, displayName: PRIYA.displayName };

const BENS_REPORTS: SmallGroupFinding = {
  ratee: BEN,
  raterGroupType: 'DIRECT_REPORT',
  assignedCount: 2,
  minimum: 3,
};
const AISHAS_PEERS: SmallGroupFinding = {
  ratee: AISHA,
  raterGroupType: 'PEER',
  assignedCount: 1,
  minimum: 3,
};

async function open(
  cycle: CycleDetail,
  answers: {
    readiness?: Observable<unknown>;
    completion?: Observable<unknown>;
  } = {},
) {
  const api = {
    read: vi.fn((): Observable<unknown> => of(cycle)),
    readiness: vi.fn(() => answers.readiness ?? of(aReadiness())),
    completion: vi.fn(() => answers.completion ?? of(aCompletion())),
    activate: vi.fn((): Observable<unknown> => of(anActiveCycle())),
    close: vi.fn((): Observable<unknown> => of(aClosedCycle())),
    releaseResults: vi.fn(
      (): Observable<unknown> => of(aClosedCycle({ resultsReleased: true })),
    ),
  };
  const bindings = {
    read: vi.fn(() =>
      of({
        cycleId: cycle.id,
        templateId: STANDARD_REPORT_TEMPLATE_ID,
        templateName: 'Standard report',
        templateVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
        versionNumber: 1,
        isStandard: true,
        frozenAt: null,
      }),
    ),
    change: vi.fn(),
  };
  const view = await visit(`/admin/cycles/${CYCLE}`, ROUTES, [
    { provide: CyclesApi, useValue: api },
    // The walkthrough keeps quiet here: nothing is shown unasked.
    {
      provide: OnboardingService,
      useValue: { quiet: () => true, memory: () => NOTHING_KEPT, keep: () => undefined },
    },
    { provide: CycleBindingApi, useValue: bindings },
  ]);
  const aside = () => view.page.querySelector<HTMLElement>('.actions')!;
  const press = async (root: ParentNode, name: string) => {
    control(root, name).click();
    await view.settle();
  };
  return { ...view, api, aside, press };
}

describe('CycleOverviewPage', () => {
  beforeEach(dialogsOpenAndClose);

  it('shows the report template the cycle is bound to', async () => {
    const { page } = await open(aCycle());

    const card = page.querySelector('app-report-template-card');
    expect(said(card?.querySelector('h2'))).toBe('Report template');
    expect(allSaid(card!, '.template-facts dd')).toEqual([
      'Standard report',
      'Version 1',
    ]);
  });

  describe('a draft', () => {
    it("opens with the cycle's name and no sentence under it", async () => {
      const { page } = await open(aCycle());

      expect(said(page.querySelector('h1'))).toBe('2026 year-end review');
      expect(page.querySelector('.lede')).toBeNull();
    });

    it('says how many reviewees and assignments there are, and how many reviewees have none yet', async () => {
      const { page } = await open(
        aCycle({ rateeCount: 2, rateesWithoutAssignmentsCount: 2 }),
      );

      expect(allSaid(page, '.steps p')).toEqual([
        '2 reviewees chosen',
        'No assignments yet, 2 reviewees have none yet',
      ]);
      expect(
        Array.from(page.querySelectorAll('.steps a'), (link) =>
          link.getAttribute('href'),
        ),
      ).toEqual([
        `/admin/cycles/${CYCLE}/reviewees`,
        `/admin/cycles/${CYCLE}/assignments`,
      ]);
    });

    it('draws only the actions built for a draft: activation, and nothing that closes or releases', async () => {
      const { api, aside } = await open(aCycle());

      expect(allSaid(aside(), 'button')).toEqual(['Activate cycle']);
      expect(aside().querySelector('.btn.send')).not.toBeNull();
      expect(api.readiness).toHaveBeenCalledWith(CYCLE);
      expect(api.completion).not.toHaveBeenCalled();
    });

    it('activates behind the dialog, with no group to confirm, and then shows the cycle as active', async () => {
      const { page, api, aside, press } = await open(aCycle());

      await press(aside(), 'Activate cycle');
      expect(said(openDialog(page)?.querySelector('h2'))).toBe(
        'Activate 2026 year-end review?',
      );
      await press(openDialog(page)!, 'Activate cycle');

      expect(api.activate).toHaveBeenCalledWith(CYCLE, {
        confirmedSmallGroups: [],
      });
      expect(openDialog(page)).toBeNull();
      expect(said(page.querySelector('.lede'))).toBe(
        'Active since 1 Dec 2026. Due 18 Dec 2026.',
      );
      // The answer is the cycle as it now stands: it is not read again.
      expect(api.read).toHaveBeenCalledTimes(1);
    });

    it('keeps "Activate cycle" unavailable until every listed group is ticked, and pressing it says what is missing', async () => {
      const { page, api, aside, press, settle } = await open(aCycle(), {
        readiness: of(
          aReadiness({ smallGroups: [BENS_REPORTS, AISHAS_PEERS] }),
        ),
      });

      const button = control(aside(), 'Activate cycle');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(said(aside().querySelector('p.small'))).toBe(
        'Tick each of the 2 groups below the minimum, under Readiness.',
      );
      await press(aside(), 'Activate cycle');
      expect(openDialog(page)).toBeNull();
      expect(said(aside().querySelector('[role="status"]'))).toBe(
        'Tick each of the 2 groups below the minimum, under Readiness.',
      );

      // One ticked: still unavailable. Both ticked: available, and exactly those are sent.
      const boxes = page.querySelectorAll<HTMLInputElement>(
        'app-readiness-panel input',
      );
      boxes[0].click();
      await settle();
      await press(aside(), 'Activate cycle');
      expect(openDialog(page)).toBeNull();
      boxes[1].click();
      await settle();
      await press(aside(), 'Activate cycle');
      expect(allSaid(openDialog(page)!, 'p')).toContain(
        'You confirmed 2 groups below the minimum.',
      );
      await press(openDialog(page)!, 'Activate cycle');

      expect(api.activate).toHaveBeenCalledWith(CYCLE, {
        confirmedSmallGroups: [
          { rateeId: BEN.id, raterGroupType: 'DIRECT_REPORT' },
          { rateeId: AISHA.id, raterGroupType: 'PEER' },
        ],
      });
    });

    it('is unavailable while something stops activation, or while the cycle cannot be checked', async () => {
      const blocked = await open(aCycle(), {
        readiness: of(
          aReadiness({
            canActivate: false,
            blockers: {
              hasNoAssignments: true,
              endDateHasPassed: false,
              invalidAssignments: [],
            },
          }),
        ),
      });
      expect(
        control(blocked.aside(), 'Activate cycle').getAttribute(
          'aria-disabled',
        ),
      ).toBe('true');
      expect(said(blocked.aside().querySelector('p.small'))).toBe(
        'Fix what blocks activation first.',
      );

      const unchecked = await open(aCycle(), {
        readiness: throwError(() => new NoAnswer()),
      });
      expect(
        control(unchecked.aside(), 'Activate cycle').getAttribute(
          'aria-disabled',
        ),
      ).toBe('true');
      expect(
        said(unchecked.page.querySelector('app-readiness-panel .alert-title')),
      ).toBe('The cycle could not be checked.');
    });

    it('a refusal as not ready closes the dialog and refills the readiness from its details', async () => {
      const { page, api, aside, press } = await open(aCycle());
      api.activate.mockReturnValue(
        throwError(() =>
          aRefusal('CYCLE_NOT_READY', {
            readiness: aReadiness({
              canActivate: false,
              blockers: {
                hasNoAssignments: true,
                endDateHasPassed: false,
                invalidAssignments: [],
              },
            }),
          }),
        ),
      );

      await press(aside(), 'Activate cycle');
      await press(openDialog(page)!, 'Activate cycle');

      expect(openDialog(page)).toBeNull();
      expect(said(aside().querySelector('.alert-title'))).toBe(
        'This cycle cannot be activated yet.',
      );
      expect(allSaid(page, 'app-readiness-panel .blockers li')).toEqual([
        'No assignments yet. Go to assignments',
      ]);
      expect(page.querySelector('.lede')).toBeNull();
    });

    it('a group that appeared since the check is added to the list, unticked, and the cycle stays a draft', async () => {
      const { page, api, aside, press, settle } = await open(aCycle(), {
        readiness: of(aReadiness({ smallGroups: [BENS_REPORTS] })),
      });
      api.activate.mockReturnValue(
        throwError(() =>
          aRefusal('CYCLE_SMALL_GROUPS_NOT_CONFIRMED', {
            smallGroups: [AISHAS_PEERS],
          }),
        ),
      );

      page
        .querySelector<HTMLInputElement>('app-readiness-panel input')
        ?.click();
      await settle();
      await press(aside(), 'Activate cycle');
      await press(openDialog(page)!, 'Activate cycle');

      expect(openDialog(page)).toBeNull();
      expect(said(page.querySelector('app-readiness-panel .appeared'))).toBe(
        'New since you last checked.',
      );
      const boxes = Array.from(
        page.querySelectorAll<HTMLInputElement>('app-readiness-panel input'),
      );
      expect(boxes.map((box) => box.checked)).toEqual([true, false]);
      expect(
        control(aside(), 'Activate cycle').getAttribute('aria-disabled'),
      ).toBe('true');
    });

    it('an answer of "already active" is shown as done, and the cycle is read again', async () => {
      const { page, api, aside, press } = await open(aCycle());
      api.activate.mockReturnValue(
        throwError(() =>
          aRefusal('CYCLE_TRANSITION_NOT_ALLOWED', { status: 'ACTIVE' }),
        ),
      );

      await press(aside(), 'Activate cycle');
      api.read.mockReturnValue(of(anActiveCycle()));
      await press(openDialog(page)!, 'Activate cycle');

      expect(openDialog(page)).toBeNull();
      const notice = aside().querySelector('[role="status"].alert');
      expect(said(notice?.querySelector('.alert-title'))).toBe(
        'This cycle is already active.',
      );
      expect(said(page.querySelector('.lede'))).toContain('Active since');
    });

    it('any other failure is said inside the dialog, which stays open, and the page still shows the draft', async () => {
      const { page, api, aside, press } = await open(aCycle());
      api.activate.mockReturnValue(throwError(() => new NoAnswer()));

      await press(aside(), 'Activate cycle');
      await press(openDialog(page)!, 'Activate cycle');

      expect(said(openDialog(page)?.querySelector('.alert-title'))).toBe(
        'The cycle could not be activated.',
      );
      expect(page.querySelector('.lede')).toBeNull();
    });
  });

  describe('an active cycle', () => {
    it('shows the four figures and the rate as the server sent it', async () => {
      const { page, api } = await open(anActiveCycle());

      expect(api.completion).toHaveBeenCalledWith(CYCLE);
      expect(api.readiness).not.toHaveBeenCalled();
      expect(allSaid(page, '.figures dt')).toEqual([
        'Assignments',
        'Submitted',
        'In progress',
        'Not started',
      ]);
      expect(allSaid(page, '.figures dd')).toEqual(['124', '88', '20', '16']);
      expect(said(page.querySelector('.rate'))).toBe('71% complete');
      expect(allSaid(page, 'h2')).toContain('Completion');
    });

    it.each([
      [955, 956, 99],
      [1, 956, 1],
    ])(
      'with %i of %i submitted reads %i%%, because the browser rounds nothing',
      async (submitted, total, percent) => {
        const overall = {
          totalCount: total,
          submittedCount: submitted,
          inProgressCount: 0,
          notStartedCount: total - submitted,
          outstandingCount: total - submitted,
          percentComplete: percent,
        };
        const { page } = await open(anActiveCycle(), {
          completion: of(aCompletion({ overall })),
        });

        expect(said(page.querySelector('.rate'))).toBe(`${percent}% complete`);
      },
    );

    it('gives the same numbers for each rater group, and a row for them all', async () => {
      const { page } = await open(anActiveCycle());

      const rows = Array.from(
        page.querySelectorAll(
          'app-completion-summary tbody tr, app-completion-summary tfoot tr',
        ),
      ).map((row) => [
        said(row.querySelector('th'))?.split(' ')[0],
        ...allSaid(row, 'td'),
      ]);
      expect(rows).toEqual([
        ['Self', '10 of 12', '1', '1', '83%'],
        ['Manager', '9 of 12', '2', '1', '75%'],
        ['Peers', '41 of 60', '11', '8', '68%'],
        ['Direct', '28 of 40', '6', '6', '70%'],
        ['All', '88 of 124', '20', '16', '71%'],
      ]);
    });

    it('says so when the cycle has no assignments, and shows no figure of nought', async () => {
      const none = {
        totalCount: 0,
        submittedCount: 0,
        inProgressCount: 0,
        notStartedCount: 0,
        outstandingCount: 0,
        percentComplete: null,
      };
      const { page } = await open(anActiveCycle(), {
        completion: of(aCompletion({ overall: none, groups: [] })),
      });

      expect(said(page.querySelector('app-completion-summary'))).toBe(
        'No assignments',
      );
    });

    it('shows a placeholder while the figures load, and "Try again" when they cannot be read', async () => {
      const loading = await open(anActiveCycle(), {
        completion: new Subject(),
      });
      expect(loading.page.querySelector('section app-skeleton')).not.toBeNull();
      expect(loading.page.querySelector('app-completion-summary')).toBeNull();

      const failed = await open(anActiveCycle(), {
        completion: throwError(() => new NoAnswer()),
      });
      expect(said(failed.page.querySelector('section .alert-title'))).toBe(
        'Completion figures could not be loaded.',
      );
      failed.api.completion.mockReturnValue(of(aCompletion()));
      await failed.press(
        failed.page.querySelector('section app-cycle-failed')!,
        'Try again',
      );
      expect(
        failed.page.querySelector('app-completion-summary'),
      ).not.toBeNull();
    });

    it('draws "Close cycle" and no control that activates or releases', async () => {
      const { aside } = await open(anActiveCycle());

      expect(allSaid(aside(), 'button')).toEqual(['Close cycle']);
    });

    it('the closing dialog states numbers read from the route when it opens, and closing shows the cycle closed', async () => {
      const { page, api, aside, press } = await open(anActiveCycle());
      const atClosing = {
        totalCount: 40,
        submittedCount: 23,
        inProgressCount: 6,
        notStartedCount: 11,
        outstandingCount: 17,
        percentComplete: 58,
      };
      api.completion.mockReturnValue(of(aCompletion({ overall: atClosing })));

      await press(aside(), 'Close cycle');

      expect(api.completion).toHaveBeenCalledTimes(2);
      expect(allSaid(openDialog(page)!, 'p').slice(0, 2)).toEqual([
        '17 assignments are unfinished and will not count.',
        '2 reviewees would have a group not shown in their report.',
      ]);

      await press(openDialog(page)!, 'Close cycle');

      expect(api.close).toHaveBeenCalledWith(CYCLE);
      expect(openDialog(page)).toBeNull();
      expect(said(page.querySelector('.lede'))).toBe(
        'Closed 22 Dec 2026. Results are ready, not released.',
      );
    });

    it('"Keep it active" changes nothing', async () => {
      const { page, api, aside, press } = await open(anActiveCycle());

      await press(aside(), 'Close cycle');
      await press(openDialog(page)!, 'Keep it active');

      expect(api.close).not.toHaveBeenCalled();
      expect(openDialog(page)).toBeNull();
      expect(said(page.querySelector('.lede'))).toContain('Active since');
    });

    it('a closing that finds the cycle closed is shown as done', async () => {
      const { page, api, aside, press } = await open(anActiveCycle());
      api.close.mockReturnValue(
        throwError(() =>
          aRefusal('CYCLE_TRANSITION_NOT_ALLOWED', { status: 'CLOSED' }),
        ),
      );

      await press(aside(), 'Close cycle');
      api.read.mockReturnValue(of(aClosedCycle()));
      await press(openDialog(page)!, 'Close cycle');

      expect(said(aside().querySelector('.alert-title'))).toBe(
        'This cycle is already closed.',
      );
      expect(said(page.querySelector('.lede'))).toContain('Closed ');
    });

    it('does not open the dialog when its numbers cannot be read, and says so', async () => {
      const { page, api, aside, press } = await open(anActiveCycle());
      api.completion.mockReturnValue(throwError(() => new NoAnswer()));

      await press(aside(), 'Close cycle');

      expect(openDialog(page)).toBeNull();
      expect(said(aside().querySelector('.alert-title'))).toBe(
        'Completion figures could not be loaded, so nothing was closed.',
      );
    });

    it('says so when feedback was due and the cycle is still open', async () => {
      const { page } = await open(anActiveCycle({ isPastEndDate: true }));

      expect(said(page.querySelector('.lede'))).toBe(
        'Active since 1 Dec 2026. Was due 18 Dec 2026.',
      );
    });
  });

  describe('a closed cycle', () => {
    const results = (page: HTMLElement) =>
      allSaid(
        Array.from(page.querySelectorAll('section')).find(
          (section) => said(section.querySelector('h2')) === 'Results',
        )!,
        '.card-b p',
      );

    it.each([
      [
        'COMPUTED',
        '2026-12-22T06:07:00.000Z',
        'Results are ready. Computed on 22 Dec 2026, 14:07.',
      ],
      ['COMPUTING', null, 'Results are being computed.'],
      ['NOT_COMPUTED', null, 'Results are not computed yet.'],
      ['FAILED', null, 'Results could not be computed.'],
    ] as const)(
      'results that are %s read in words',
      async (resultsStatus, computedAt, sentence) => {
        const { page } = await open(
          aClosedCycle({
            resultsStatus,
            resultsComputedAt: computedAt as IsoDateTime | null,
          }),
        );

        expect(results(page)[0]).toBe(sentence);
        expect(results(page).at(-1)).toBe('Not released.');
      },
    );

    it('results that could not be computed lead to the way reporting provides', async () => {
      const { page } = await open(
        aClosedCycle({ resultsStatus: 'FAILED', resultsComputedAt: null }),
      );

      expect(results(page)[1]).toContain(
        'Compute them from the reports.',
      );
      expect(
        control(page, 'Open reports').getAttribute('href'),
      ).toBe(`/admin/reports/${CYCLE}`);
    });

    it('offers "Release results" only when results are ready and not released', async () => {
      const ready = await open(aClosedCycle());
      expect(allSaid(ready.aside(), 'button')).toEqual(['Release results']);

      const computing = await open(
        aClosedCycle({ resultsStatus: 'COMPUTING', resultsComputedAt: null }),
      );
      expect(computing.aside().querySelector('button')).toBeNull();

      const released = await open(aClosedCycle({ resultsReleased: true }));
      expect(released.aside().querySelector('button')).toBeNull();
    });

    it('the release dialog says who will be able to read which reports; afterwards the page says by whom and when', async () => {
      const { page, api, aside, press } = await open(aClosedCycle());
      api.releaseResults.mockReturnValue(
        of(
          aClosedCycle({
            resultsReleased: true,
            resultsReleaseChangedBy: BY_PRIYA,
            resultsReleaseChangedAt: '2026-12-23T01:00:00.000Z' as IsoDateTime,
          }),
        ),
      );

      await press(aside(), 'Release results');
      const dialog = openDialog(page)!;
      expect(said(dialog.querySelector('h2'))).toBe(
        'Release the results of 2026 year-end review?',
      );
      expect(allSaid(dialog, 'p')[0]).toBe(
        'Reviewees and their managers will be able to read the reports.',
      );
      expect(said(dialog.querySelector('.modal-actions'))).toBe(
        'Release results Cancel',
      );
      await press(dialog, 'Release results');

      expect(api.releaseResults).toHaveBeenCalledWith(CYCLE);
      expect(openDialog(page)).toBeNull();
      expect(said(page.querySelector('.lede'))).toBe(
        'Closed 22 Dec 2026. Results are released.',
      );
      expect(results(page).at(-1)).toContain(
        'Released by Priya Norwood on 23 Dec 2026, 09:00.',
      );
      expect(aside().querySelector('button')).toBeNull();
    });

    it.each([
      [
        aRefusal('CYCLE_RESULTS_NOT_READY', { resultsStatus: 'COMPUTING' }),
        'Results are still being computed.',
      ],
      [
        aRefusal('CYCLE_RESULTS_ALREADY_RELEASED'),
        'The results are already released.',
      ],
    ])(
      'a refused release reads as its code has it, and the cycle is read again',
      async (refusal, sentence) => {
        const { page, api, aside, press } = await open(aClosedCycle());
        api.releaseResults.mockReturnValue(throwError(() => refusal));

        await press(aside(), 'Release results');
        await press(openDialog(page)!, 'Release results');

        expect(openDialog(page)).toBeNull();
        expect(said(aside().querySelector('.alert-title'))).toBe(sentence);
        expect(api.read).toHaveBeenCalledTimes(2);
      },
    );

    it('heads its completion figures as final', async () => {
      const { page } = await open(aClosedCycle(), {
        completion: of(aCompletion({ isFinal: true })),
      });

      expect(allSaid(page, 'h2')).toContain('Final figures');
    });

    it('says when a release was withdrawn, by whom and when', async () => {
      const { page } = await open(
        aClosedCycle({
          resultsReleaseChangedBy: BY_PRIYA,
          resultsReleaseChangedAt: '2026-12-24T02:30:00.000Z' as IsoDateTime,
        }),
      );

      expect(results(page).at(-1)).toBe(
        'Not released. Release withdrawn by Priya Norwood on 24 Dec 2026, 10:30.',
      );
    });
  });

  it('shows the configuration read-only, and who created, activated and closed the cycle and when', async () => {
    const { page } = await open(
      aClosedCycle({ description: 'For the whole of Engineering.', minimum: 4 }),
    );

    expect(allSaid(page, '.facts dt')).toEqual([
      'Survey',
      'Description',
      'Start date',
      'End date',
      'Rater groups',
      'Minimum',
    ]);
    expect(allSaid(page, '.facts dd')).toEqual([
      'Team 360, version 2',
      'For the whole of Engineering.',
      '1 Dec 2026',
      '18 Dec 2026',
      "Self Shown with the reviewer's name Manager Shown with the reviewer's name Peers Anonymous, shown only as a group Direct reports Anonymous, shown only as a group",
      '4 responses per anonymous group',
    ]);
    const history = Array.from(page.querySelectorAll('section')).find(
      (section) => said(section.querySelector('h2')) === 'History',
    )!;
    expect(allSaid(history, 'li')).toEqual([
      'Created by Priya Norwood on 20 Nov 2026, 09:30.',
      'Activated by Priya Norwood on 1 Dec 2026, 09:30.',
      'Closed by Priya Norwood on 22 Dec 2026, 14:05.',
    ]);
    expect(page.querySelector('.facts input, .facts select')).toBeNull();
  });

  it('an archived cycle offers nothing that changes it', async () => {
    const { page, aside } = await open(
      aClosedCycle({
        status: 'ARCHIVED',
        archivedBy: BY_PRIYA,
        archivedAt: '2027-01-05T02:00:00.000Z' as IsoDateTime,
      }),
    );

    expect(aside().querySelector('button')).toBeNull();
    expect(said(page.querySelector('.lede'))).toBe(
      'Archived 5 Jan 2027. It can no longer be changed.',
    );
  });

  it('says that a cycle with no anonymous group has no minimum', async () => {
    const { page } = await open(
      aCycle({
        minimum: null,
        raterGroups: aCycle().raterGroups.filter((group) => !group.isAnonymous),
      }),
    );

    expect(allSaid(page, '.facts dd').at(-1)).toBe(
      'No anonymous groups',
    );
  });
});
