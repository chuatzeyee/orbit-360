import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { REPORTS_TO_READ } from '../../../core/layout/report-availability';
import { words, wordsOf } from '../report-view/testing/render';
import { ReaderReportsPage } from './reader-reports.page';
import type { ReaderView } from './reader.words';
import {
  CYCLE,
  ME,
  ReaderApiStandIn,
  answer,
  cycleA,
  mineOf,
  person,
  refuse,
  standIns,
  teamOf,
} from './testing/reader-api.stand-in';

function open(view: ReaderView = 'mine') {
  const api = new ReaderApiStandIn();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...standIns(api)],
  });
  const fixture = TestBed.createComponent(ReaderReportsPage);
  fixture.componentRef.setInput('view', view);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  return { api, page, settle: () => fixture.detectChanges() };
}

const GITA = person('u-gita', 'Gita Ross');
const BEN = person('u-ben', 'Ben Lund');

describe('ReaderReportsPage', () => {
  it('while loading shows the loading form and no list, empty words or failure', () => {
    const { page } = open();

    expect(page.querySelector('app-skeleton')).not.toBeNull();
    expect(
      page.querySelector('article, app-empty-state, [role="alert"]'),
    ).toBeNull();
  });

  it('lists a released cycle by name with its closing date and a way to the report', () => {
    const { api, page, settle } = open();

    answer(api.calls.mine, mineOf({ cycle: cycleA, rateeId: ME }));
    answer(api.calls.team, teamOf());
    settle();

    const card = page.querySelector('article');
    expect(words(card)).toContain('Mid-year 360 review 2026');
    expect(words(card)).toContain('Closed 26 Jun 2026');
    const link = card?.querySelector('a');
    expect(words(link)).toBe('Open report');
    expect(link?.getAttribute('href')).toBe(`/reports/${CYCLE}/${ME}`);
  });

  it('shows no figure, completion or rater group in a row', () => {
    const { api, page, settle } = open('team');

    answer(api.calls.mine, mineOf());
    answer(api.calls.team, teamOf({ cycle: cycleA, ratees: [BEN, GITA] }));
    settle();

    const text = wordsOf(page, 'article').join(' ');
    expect(text).not.toMatch(/\d+(\.\d+)? out of|%|average|peers|responded/i);
  });

  it('lists each person of the team under the cycle, each with a way to their report', () => {
    const { api, page, settle } = open('team');

    answer(api.calls.mine, mineOf());
    answer(api.calls.team, teamOf({ cycle: cycleA, ratees: [BEN, GITA] }));
    settle();

    const links = Array.from(page.querySelectorAll('.people a'), (a) => [
      words(a.querySelector('.who')),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Ben Lund', `/reports/team/${CYCLE}/u-ben`],
      ['Gita Ross', `/reports/team/${CYCLE}/u-gita`],
    ]);
    expect(words(page.querySelector('article'))).toContain('2 people');
  });

  it('opened with nothing to list says there is no report yet and when one appears, not a refusal', () => {
    const { api, page, settle } = open();

    answer(api.calls.mine, mineOf());
    answer(api.calls.team, teamOf());
    settle();

    const empty = page.querySelector('app-empty-state');
    expect(words(empty)).toContain('No reports yet');
    expect(words(empty)).toContain('once your administrators release the results');
    expect(page.querySelector('[role="alert"]')).toBeNull();
    expect(words(page.querySelector('app-callout'))).toContain(
      'How anonymity works',
    );
    expect(page.querySelector('nav.views')).toBeNull();
  });

  it('offers the way to the team list from an empty My reports when the team list has rows', () => {
    const { api, page, settle } = open();

    answer(api.calls.mine, mineOf());
    answer(api.calls.team, teamOf({ cycle: cycleA, ratees: [GITA] }));
    settle();

    const views = Array.from(page.querySelectorAll('nav.views a'), (a) => [
      words(a),
      a.getAttribute('aria-current'),
    ]);
    expect(views).toEqual([
      ['My reports', 'page'],
      ['Team reports', null],
    ]);
    expect(page.querySelector('app-empty-state a')?.getAttribute('href')).toBe(
      '/reports/team',
    );
  });

  it('a failed load says what could not be loaded, offers Try again and is not the empty state', () => {
    const { api, page, settle } = open();

    refuse(api.calls.mine, 'INTERNAL_ERROR');
    settle();

    expect(words(page.querySelector('[role="alert"]'))).toContain(
      'The reports could not be loaded.',
    );
    expect(words(page.querySelector('[role="alert"]'))).toContain('req-9');
    expect(page.querySelector('app-empty-state')).toBeNull();

    (page.querySelector('.failed button') as HTMLButtonElement).click();
    expect(api.calls.mine).toHaveLength(2);
  });

  it('tells the navigation what there is to read', () => {
    const { api, settle } = open();

    answer(api.calls.mine, mineOf());
    answer(api.calls.team, teamOf({ cycle: cycleA, ratees: [GITA] }));
    settle();

    expect(TestBed.inject(REPORTS_TO_READ)()).toEqual({
      own: false,
      team: true,
    });
  });
  it('names the cycle of each way to a report, so two links to one person can be told apart', () => {
    const { api, page, settle } = open('team');

    answer(api.calls.mine, mineOf({ cycle: cycleA, rateeId: ME }));
    answer(api.calls.team, teamOf({ cycle: cycleA, ratees: [BEN] }));
    settle();

    const link = page.querySelector('.people a');
    const described = page.querySelector(
      `#${link?.getAttribute('aria-describedby')}`,
    );
    expect(words(described)).toBe('Mid-year 360 review 2026');
  });
});
