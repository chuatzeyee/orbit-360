import type { ActiveCycleHome, DateOnly } from '@orbit360/contract';
import { headline, statusLine } from './headline';
import {
  aClosedView,
  aDraftView,
  aHome,
  anActiveView,
  everythingIn,
} from './home.testing';

/** The sentence with its no-break spaces as plain ones, to be read as a person reads it. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

function withSubmitted(submittedCount: number, percentComplete: number) {
  const view = anActiveView();
  return {
    ...view,
    completion: { ...view.completion, submittedCount, percentComplete },
  };
}

describe('headline', () => {
  it('an active cycle with two or more days left: "Eight days left, and 604 of 956 responses are in."', () => {
    expect(plain(headline(aHome()))).toBe(
      'Eight days left, and 604 of 956 responses are in.',
    );
  });

  it('keeps "604 of 956" on one line', () => {
    expect(headline(aHome())).toContain('604\u00a0of\u00a0956');
  });

  it('a number of days above ten is a figure', () => {
    expect(plain(headline(aHome(anActiveView({ daysLeft: 11 }))))).toBe(
      '11 days left, and 604 of 956 responses are in.',
    );
  });

  it('one day left', () => {
    expect(plain(headline(aHome(anActiveView({ daysLeft: 1 }))))).toBe(
      'One day left, and 604 of 956 responses are in.',
    );
  });

  it('the end date is today', () => {
    expect(plain(headline(aHome(anActiveView({ daysLeft: 0 }))))).toBe(
      'Today is the last day, and 604 of 956 responses are in.',
    );
  });

  it('the end date has passed', () => {
    expect(plain(headline(aHome(anActiveView({ daysLeft: -3 }))))).toBe(
      'The end date has passed, and 604 of 956 responses are in.',
    );
  });

  it('every response in, whatever the days left: "All 956 responses are in."', () => {
    expect(headline(aHome(everythingIn()))).toBe('All 956 responses are in.');
    expect(headline(aHome({ ...everythingIn(), daysLeft: -3 }))).toBe(
      'All 956 responses are in.',
    );
  });

  it('955 of 956 is not "all": the days are still counted', () => {
    expect(plain(headline(aHome(withSubmitted(955, 99))))).toBe(
      'Eight days left, and 955 of 956 responses are in.',
    );
  });

  it('a cycle with no assignments is never said to have all of them in', () => {
    const view = anActiveView();
    const none = {
      ...view,
      completion: {
        totalCount: 0,
        submittedCount: 0,
        inProgressCount: 0,
        notStartedCount: 0,
        outstandingCount: 0,
        percentComplete: null,
      },
    };

    expect(plain(headline(aHome(none)))).toBe(
      'Eight days left, and 0 of 0 responses are in.',
    );
  });

  it('a draft in view: "No cycle is active. Year-end 360 review 2026 is a draft."', () => {
    expect(headline(aHome(aDraftView()))).toBe(
      'No cycle is active. Year-end 360 review 2026 is a draft.',
    );
  });

  it('a draft chosen while another cycle is active does not say that none is active', () => {
    const home = aHome(aDraftView(), {
      cycleCounts: {
        draftCount: 1,
        activeCount: 1,
        closedCount: 0,
        archivedCount: 0,
      },
    });

    expect(headline(home)).toBe('Year-end 360 review 2026 is a draft.');
  });

  it('a closed cycle in view, with the date it was closed and its two counts', () => {
    expect(plain(headline(aHome(aClosedView())))).toBe(
      'Mid-year 360 review 2026 closed on 26 Jun 2026 with 801 of 956 responses.',
    );
  });

  it('the date a cycle closed is the date in product time, whatever the device', () => {
    // 23:30 on 26 Jun in UTC is already 27 Jun in product time.
    const view = aClosedView({
      closedAt: '2026-06-26T23:30:00.000Z' as never,
    });

    expect(plain(headline(aHome(view)))).toContain('closed on 27 Jun 2026');
  });

  it('no cycle has ever been created: "No cycles yet."', () => {
    expect(headline(aHome(null))).toBe('No cycles yet.');
  });

  it('the only cycles are archived: "No cycle is active."', () => {
    const home = aHome(null, {
      cycleCounts: {
        draftCount: 0,
        activeCount: 0,
        closedCount: 0,
        archivedCount: 2,
      },
    });

    expect(headline(home)).toBe('No cycle is active.');
  });
});

describe('statusLine', () => {
  it('from day 1 to the last day: "Active, day 18 of 26"', () => {
    expect(statusLine(anActiveView())).toBe('Active, day 18 of 26');
  });

  it('the first and the last day are days of the cycle', () => {
    expect(statusLine(anActiveView({ dayOfCycle: 1, daysLeft: 25 }))).toBe(
      'Active, day 1 of 26',
    );
    expect(statusLine(anActiveView({ dayOfCycle: 26, daysLeft: 0 }))).toBe(
      'Active, day 26 of 26',
    );
  });

  it('after the last day it says how many days ago the cycle ended, and that it is still active', () => {
    expect(statusLine(anActiveView({ dayOfCycle: 29, daysLeft: -3 }))).toBe(
      'Active, ended 3 days ago',
    );
    expect(statusLine(anActiveView({ dayOfCycle: 27, daysLeft: -1 }))).toBe(
      'Active, ended 1 day ago',
    );
  });

  it('before day 1 it says when the cycle starts', () => {
    const view: ActiveCycleHome = anActiveView({
      dayOfCycle: -4,
      daysLeft: 30,
      cycle: {
        ...anActiveView().cycle,
        startDate: '2026-12-01' as DateOnly,
      },
    });

    expect(plain(statusLine(view))).toBe('Active, starts on 1 Dec 2026');
  });
});

