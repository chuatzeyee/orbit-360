import {
  MID_YEAR,
  NEXT_YEAR,
  YEAR_END,
  aClosedView,
  aDraftView,
  aHome,
  anActiveView,
  everythingIn,
} from './home.testing';
import {
  type NextPage,
  PAGE_BUILT,
  allCycles,
  nextActions,
  seeNotStarted,
} from './next-actions';

const EVERY_PAGE = Object.fromEntries(
  Object.keys(PAGE_BUILT).map((page) => [page, true]),
) as Record<NextPage, boolean>;
const NO_PAGE = Object.fromEntries(
  Object.keys(PAGE_BUILT).map((page) => [page, false]),
) as Record<NextPage, boolean>;

/** The actions as a person reads them: the words, and where each leads. */
function read(actions: ReturnType<typeof nextActions>) {
  return actions.map(({ label, link, query }) => [
    label,
    link.join('/') + (query ? `?${new URLSearchParams(query)}` : ''),
  ]);
}

describe('nextActions', () => {
  it('an active cycle: everyone who owes feedback, changing the end date, closing the cycle', () => {
    expect(read(nextActions(aHome(), EVERY_PAGE))).toEqual([
      ['See all 154 people', `/admin/dashboard/${YEAR_END}/owing`],
      [
        'Change end date',
        `/admin/cycles/${YEAR_END}?action=change-end-date`,
      ],
      ['Close cycle', `/admin/cycles/${YEAR_END}?action=close`],
    ]);
  });

  it('once the end date has passed, closing and changing the end date come first', () => {
    const home = aHome(anActiveView({ daysLeft: -3, dayOfCycle: 29 }));

    expect(nextActions(home, EVERY_PAGE).map(({ label }) => label)).toEqual([
      'Close cycle',
      'Change end date',
      'See all 154 people',
    ]);
  });

  it('where nobody owes feedback there is no list of them to see', () => {
    expect(
      nextActions(aHome(everythingIn()), EVERY_PAGE).map(({ label }) => label),
    ).toEqual(['Change end date', 'Close cycle']);
  });

  it('a draft: continue setting it up, on the cycle’s own page', () => {
    expect(read(nextActions(aHome(aDraftView()), EVERY_PAGE))).toEqual([
      ['Continue setting up', `/admin/cycles/${NEXT_YEAR}`],
    ]);
  });

  it('a closed cycle: its reports and exporting it, which are one page', () => {
    expect(read(nextActions(aHome(aClosedView()), EVERY_PAGE))).toEqual([
      ['Read reports', `/admin/reports/${MID_YEAR}`],
      ['Export reports', `/admin/reports/${MID_YEAR}`],
    ]);
  });

  it('no cycle and a survey version on offer: create a cycle', () => {
    const home = aHome(null, { surveyVersionOnOffer: true });

    expect(read(nextActions(home, EVERY_PAGE))).toEqual([
      ['Create cycle', '/admin/cycles/new'],
    ]);
  });

  it('no cycle and no version on offer: the way to the surveys', () => {
    expect(read(nextActions(aHome(null), EVERY_PAGE))).toEqual([
      ['Go to surveys', '/admin/surveys'],
    ]);
  });

  it('an action whose page is not built is absent, not shown as unavailable', () => {
    for (const home of [
      aHome(),
      aHome(aDraftView()),
      aHome(aClosedView()),
      aHome(null),
    ]) {
      expect(nextActions(home, NO_PAGE)).toEqual([]);
    }
    expect(
      nextActions(aHome(), { ...NO_PAGE, CLOSE_CYCLE: true }).map(
        ({ label }) => label,
      ),
    ).toEqual(['Close cycle']);
  });

  it('the full list of people who owe feedback is not built yet', () => {
    expect(PAGE_BUILT.OWING_LIST).toBe(false);
  });
});

describe('seeNotStarted', () => {
  it('"See all 58 people" opens the full list already narrowed to those who have not started', () => {
    const action = seeNotStarted(anActiveView(), EVERY_PAGE);

    expect(action && read([action])).toEqual([
      [
        'See all 58 people',
        `/admin/dashboard/${YEAR_END}/owing?progress=NOT_STARTED`,
      ],
    ]);
  });

  it('is absent while that list is not built, and where everyone not started is already shown', () => {
    expect(seeNotStarted(anActiveView(), NO_PAGE)).toBeNull();
    expect(
      seeNotStarted(anActiveView({ owingNotStartedCount: 6 }), EVERY_PAGE),
    ).toBeNull();
  });
});

describe('allCycles', () => {
  it('leads to the cycles list where there are more cycles than the control lists', () => {
    const home = aHome(anActiveView(), {
      cycleCounts: {
        draftCount: 2,
        activeCount: 1,
        closedCount: 20,
        archivedCount: 5,
      },
    });

    expect(allCycles(home, EVERY_PAGE)).toMatchObject({
      label: 'All cycles',
      link: ['/admin/cycles'],
    });
    expect(allCycles(home, NO_PAGE)).toBeNull();
  });

  it('is absent where the control lists every cycle that is not archived', () => {
    expect(allCycles(aHome(), EVERY_PAGE)).toBeNull();
  });
});
