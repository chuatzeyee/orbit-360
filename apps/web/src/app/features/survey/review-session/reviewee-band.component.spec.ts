import { rating } from '../form/answers';
import { allSaid, said } from '../testing/render';
import { RevieweeBandComponent } from './reviewee-band.component';
import { RevieweeRelationshipsComponent } from './reviewee-relationships.component';
import {
  LIKELY,
  LISE,
  NURUL,
  RAJESH,
  RATERS_MANAGER,
  REPORTS_TO_RATER,
  REQUIRED,
  SECTION_A,
  SECTION_B,
  TAN,
  aMember,
  aSession,
  firstAnswered,
  submitted,
} from './testing/review-session.fixture';
import { draw, openStore } from './testing/review-session.stub';

function sixAndNone() {
  return aSession([
    aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
    aMember(RAJESH, 2, 'Rajesh Keswick'),
    aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(8) }),
    aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
  ]);
}

function band(detail = sixAndNone()) {
  const { store, api } = openStore(detail);
  const fixture = draw(RevieweeBandComponent);
  const host = fixture.nativeElement as HTMLElement;
  return {
    store,
    api,
    fixture,
    host,
    heads: () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('button.head')),
  };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('RevieweeBandComponent: the reviewees, kept in view', () => {
  it('lists the reviewees in order, each with initials, full name and count', () => {
    const { host, heads } = band();

    expect(host.getAttribute('role')).toBe('group');
    expect(host.getAttribute('aria-label')).toBe('Reviewees');
    expect(heads().map((head) => head.getAttribute('data-who'))).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(allSaid(host, '.head-name')).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
    ]);
    // Every question counts, optional ones included: twelve required and three optional.
    expect(allSaid(host, '.head-n')).toEqual([
      '6 of 15',
      '0 of 15',
      '8 of 15',
      '0 of 15',
    ]);
    expect(allSaid(host, 'app-avatar')).toEqual(['TW', 'RK', 'NH', 'LJ']);
    // More than three reviewees: the names give way to rings and counts on screen.
    expect(host.classList).toContain('many');
  });

  it('a count changes as soon as an answer is given', () => {
    const { store, fixture, host } = band();

    store.answer(TAN, REQUIRED[6].id, rating(3));
    fixture.detectChanges();

    expect(allSaid(host, '.head-n')[0]).toBe('7 of 15');
  });

  it('an answer to an optional question moves the count', () => {
    const { store, fixture, host } = band();

    store.answer(TAN, LIKELY.id, rating(8));
    fixture.detectChanges();

    expect(allSaid(host, '.head-n')[0]).toBe('7 of 15');
  });

  it('says for each the relationship alone, from the rater group; how answers are shown is said in the notes beside the sections', () => {
    const { host } = band(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(LISE, 2, 'Lise Jo Hurst', REPORTS_TO_RATER),
        aMember(RAJESH, 3, 'Dr Oda Bea Linden', RATERS_MANAGER),
      ]),
    );

    expect(allSaid(host, '.head-rel')).toEqual([
      'Your peer.',
      'Reports to you.',
      'Your manager.',
    ]);
    expect(said(host)).not.toContain('combined');
  });

  it('each entry is a button named with the full name, the relationship and the count in words', () => {
    const { heads } = band();

    expect(heads().map((head) => head.getAttribute('aria-label'))).toEqual([
      'Tansy Wynn Lowe. Your peer. 6 of 15 answered.',
      'Rajesh Keswick. Your peer. 0 of 15 answered.',
      'Nurul Hartley. Your peer. 8 of 15 answered.',
      'Lise Jo Hurst. Reports to you. 0 of 15 answered.',
    ]);
    expect(heads().every((head) => head.type === 'button')).toBe(true);
  });

  it('pressing an entry reaches that reviewee’s first gap, in another section too', () => {
    const { store, heads } = band();

    heads()[2].click();

    expect(store.currentSection()).toBe(SECTION_B);
    expect(store.toFocus()).not.toBeNull();
  });

  it('with no gap it moves nothing and says that every required answer for them is in', () => {
    const { store, fixture, host, heads } = band(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(12) }),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    const status = host.querySelector('[role="status"].band-said');
    expect(said(status)).toBe('');

    heads()[0].click();
    fixture.detectChanges();

    expect(store.currentSection()).toBe(SECTION_A);
    expect(store.toFocus()).toBeNull();
    expect(said(status)).toBe('Every required answer for Tansy Wynn Lowe is in.');
  });

  it('a submitted reviewee reads "Submitted" with the date and time, in place of the count', () => {
    const { host, heads } = band(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );

    expect(allSaid(host, '.head-n')).toEqual(['Submitted', '0 of 15']);
    expect(said(heads()[0])).toContain('26 Nov 2026, 10:47');
    expect(
      heads()[0]
        .getAttribute('aria-label')
        ?.replace(/\u00a0/g, ' '),
    ).toBe(
      'Tansy Wynn Lowe. Your peer. Submitted 26 Nov 2026, 10:47.',
    );
    expect(heads()[0].querySelector('svg use')?.getAttribute('href')).toBe(
      '#i-submitted',
    );
  });

  it('carries no save status of its own: the session bar holds the one save status', () => {
    const { host } = band();

    expect(host.querySelector('app-survey-save-status')).toBeNull();
  });

  it('no rule of the band cuts a name short', () => {
    const styles = (
      RevieweeBandComponent as unknown as { ɵcmp: { styles: string[] } }
    ).ɵcmp.styles.join('\n');

    expect(styles).toContain('.head-name');
    expect(styles).not.toMatch(/text-overflow|ellipsis|line-clamp/);
  });
});

describe('RevieweeRelationshipsComponent: who is who, where the band is a strip', () => {
  it('lists every reviewee by full name with the relationship alone', () => {
    openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(LISE, 2, 'Lise Jo Hurst', REPORTS_TO_RATER),
        submitted(RAJESH, 3, 'Dr Oda Bea Linden', RATERS_MANAGER),
      ]),
    );
    const host = draw(RevieweeRelationshipsComponent)
      .nativeElement as HTMLElement;

    expect(host.querySelector('ul')?.getAttribute('aria-label')).toBe(
      'Reviewees and your relationship to each',
    );
    expect(
      allSaid(host, 'li').map((line) => line.replace(/^[A-Z]{2} /, '')),
    ).toEqual([
      'Tansy Wynn Lowe Your peer.',
      'Lise Jo Hurst Reports to you.',
      'Dr Oda Bea Linden Your manager. Submitted 26 Nov 2026, 10:47.',
    ]);
    expect(
      Array.from(host.querySelectorAll('li'), (li) =>
        li.getAttribute('data-who'),
      ),
    ).toEqual(['1', '2', '3']);
  });
});
