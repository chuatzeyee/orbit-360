import { TestBed } from '@angular/core/testing';
import { REPORTS_TO_READ } from '../../../core/layout/report-availability';
import {
  ReaderApiStandIn,
  answer,
  cycleA,
  mineOf,
  person,
  refuse,
  standIns,
  teamOf,
  ME,
} from '../reader/testing/reader-api.stand-in';
import { ReportsToRead, availability } from './reports-to-read';

function setUp() {
  const api = new ReaderApiStandIn();
  TestBed.configureTestingModule({ providers: standIns(api) });
  return {
    api,
    reader: TestBed.inject(ReportsToRead),
    toRead: TestBed.inject(REPORTS_TO_READ),
  };
}

describe('ReportsToRead', () => {
  it('offers nothing to a person with no released report', () => {
    expect(availability({ mine: [], team: [] })).toEqual({ own: false, team: false });
  });

  it('offers My reports for a released report about the person', () => {
    expect(
      availability({ mine: [{ cycle: cycleA, rateeId: ME }], team: [] }),
    ).toEqual({ own: true, team: false });
  });

  it('offers Team reports only when a cycle lists somebody', () => {
    expect(
      availability({ mine: [], team: [{ cycle: cycleA, ratees: [] }] }).team,
    ).toBe(false);
    expect(
      availability({
        mine: [],
        team: [{ cycle: cycleA, ratees: [person('u-gita', 'Gita Ross')] }],
      }).team,
    ).toBe(true);
  });

  it('refreshing sets the answers, and an answer that could not be had offers nothing', () => {
    const { api, reader, toRead } = setUp();

    reader.refresh();
    answer(api.calls.mine, mineOf({ cycle: cycleA, rateeId: ME }));
    answer(api.calls.team, teamOf());
    expect(toRead()).toEqual({ own: true, team: false });

    reader.refresh();
    refuse(api.calls.mine, null);
    expect(toRead()).toEqual({ own: false, team: false });
  });
});
