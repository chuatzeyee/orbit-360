import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FREE_SERVICE_LIMITS } from '@orbit360/contract';
import { PageBleed } from '../../core/layout/page-bleed';
import {
  PLATFORM_CONFIG_LOADER,
  SERVICE_STATUS_READER,
} from '../../core/site/service-status.store';
import { HERE } from '../../core/tenant/here';
import { NEUE_ENGINE } from '../reports/neue-view/engine/engine.token';
import { ReelEngine } from '../reports/neue-view/engine/reel-engine';
import { DEFAULT_TOKENS } from '../reports/neue-view/engine/tokens';
import type { Door } from './door/door.section';
import { EXAMPLE_FACTS } from './example/example.data';
import { LandingComponent } from './landing.component';
import { LANDING_WORDS } from './landing.words';

/** The unit runner's document has no observer of what is in the window; the page defers a part of itself on one. */
class NoObserver {
  observe(): void {
    return;
  }
  unobserve(): void {
    return;
  }
  disconnect(): void {
    return;
  }
}

@Component({
  imports: [LandingComponent],
  template: `
    <app-landing [ways]="ways" [sheet]="sheet" [door]="door" />
    <ng-template #ways><button type="button">A way in</button></ng-template>
  `,
})
class Host {
  sheet = false;
  door: Door | null = null;
}

async function render(
  sheet = false,
  subdomain = false,
  door: Door | null = null,
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The unit runner has no product style sheet to read the motion tokens from: the engine is given their defaults.
      {
        provide: NEUE_ENGINE,
        useValue: (stage: HTMLElement, chrome: () => HTMLElement | null) =>
          new ReelEngine(stage, chrome, DEFAULT_TOKENS),
      },
      { provide: PLATFORM_CONFIG_LOADER, useValue: async () => null },
      {
        provide: SERVICE_STATUS_READER,
        useValue: async () => ({ preview: false, limits: null }),
      },
      {
        provide: HERE,
        useValue: {
          place: { slug: null, routerBase: '/' },
          form: subdomain
            ? { kind: 'subdomain', baseDomain: 'service.example' }
            : { kind: 'path' },
          addressOf: (_slug: string | null, path: string) => path,
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.sheet = sheet;
  fixture.componentInstance.door = door;
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((done) => setTimeout(done));
  fixture.detectChanges();
  return { fixture, page: fixture.nativeElement as HTMLElement };
}

describe('LandingComponent, the front door at Orbit’s own address', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', NoObserver));
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it('is eight sections in order, each a region named by its title, with one first-level heading', async () => {
    const { page } = await render();
    const sections = Array.from(page.querySelectorAll<HTMLElement>('.lp-s'));
    expect(
      sections.map((section) =>
        page
          .querySelector(`#${section.getAttribute('aria-labelledby')}`)
          ?.textContent?.replace(/\s+/g, ' ')
          .trim(),
      ),
    ).toEqual([
      LANDING_WORDS.hero.title,
      LANDING_WORDS.groups.title,
      LANDING_WORDS.anonymity.title,
      LANDING_WORDS.report.title,
      LANDING_WORDS.builder.title,
      LANDING_WORDS.organisation.title,
      LANDING_WORDS.why.title,
      LANDING_WORDS.closing.title,
    ]);
    expect(sections.map((section) => section.dataset['field'])).toEqual([
      'ink',
      'paper',
      'lavender',
      'ink',
      'white',
      'paper',
      'white',
      'royal',
    ]);
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.querySelectorAll('h2')).toHaveLength(7);
  });

  it('draws the ways in twice, in the hero and at the close', async () => {
    const { page } = await render();
    expect(page.querySelector('.lp-hero')?.textContent).toContain('A way in');
    expect(page.querySelector('.lp-closing')?.textContent).toContain(
      'A way in',
    );
    expect(page.querySelector('.lp-ways--sheet')).toBeNull();
  });

  it('sets a long form on a sheet, once: it is not drawn again at the close', async () => {
    const { page } = await render(true);
    expect(
      page.querySelector('.lp-hero .lp-ways--sheet')?.textContent,
    ).toContain('A way in');
    expect(page.querySelector('.lp-closing')?.textContent).not.toContain(
      'A way in',
    );
  });

  it('hides nothing where nothing will move: no section waits for an entrance', async () => {
    const { page } = await render();
    expect(page.querySelector('.lp-armed')).toBeNull();
    expect(page.querySelector('.lp')?.classList.contains('lp-still')).toBe(
      true,
    );
  });

  it('offers the example report from three buttons, each named for what it does', async () => {
    const { page } = await render();
    const plays = Array.from(
      page.querySelectorAll<HTMLElement>('[data-act="play-example"]'),
    );
    expect(plays).toHaveLength(3);
    for (const play of plays) {
      expect(
        play.getAttribute('aria-label') ?? play.textContent?.trim(),
      ).toBe(LANDING_WORDS.hero.play);
    }
  });

  it('shows the ceilings the build was made with where Google is not offered, and writes none of its own', async () => {
    const { page } = await render();
    const table = page.querySelector('.lp-why table');
    expect(table?.querySelector('caption')?.textContent?.trim()).toBe(
      'What the free service allows',
    );
    expect(table?.textContent).toContain(`${FREE_SERVICE_LIMITS.people}`);
  });

  it('writes an organisation’s address in the form the build gives one', async () => {
    const path = await render();
    expect(
      path.page.querySelector('.lp-org__address')?.textContent?.trim(),
    ).toBe('o/your-organisation/');
    document.body.replaceChildren();
    TestBed.resetTestingModule();
    const sub = await render(false, true);
    expect(
      sub.page.querySelector('.lp-org__address')?.textContent?.trim(),
    ).toBe('your-organisation.service.example');
  });

  it('says the example report once in plain sentences, and where nothing moves lays its pages out still with no control to pause them', async () => {
    const { page } = await render();
    const minis = Array.from(page.querySelectorAll<HTMLElement>('.lp-mini'));
    expect(minis).toHaveLength(2);
    for (const mini of minis) {
      expect(mini.classList.contains('lp-mini--live')).toBe(false);
      expect(mini.querySelector('.vh')?.textContent).toContain(
        `${EXAMPLE_FACTS.overall.title}: ${EXAMPLE_FACTS.overall.figure} ${EXAMPLE_FACTS.overall.outOf}.`,
      );
      expect(
        mini.querySelector('.lp-mini__pages')?.getAttribute('aria-hidden'),
      ).toBe('true');
    }
    expect(page.querySelector('[data-act="pause-preview"]')).toBeNull();
    // The panel under the report's words shows every page of the miniature; peers are not shown, in words.
    const panel = page.querySelector('.lp-report .lp-mini');
    expect(panel?.querySelectorAll('.lp-mini__page')).toHaveLength(4);
    expect(panel?.querySelector('.is-held')?.textContent).toContain('Not shown');
    expect(panel?.querySelector('.is-held')?.textContent).not.toMatch(/\d/);
  });

  it('leads with the reasons to choose it, and folds what the free service allows under them', async () => {
    const { page } = await render();
    const why = page.querySelector('.lp-why');
    expect(
      Array.from(why?.querySelectorAll('.lp-why__reasons li') ?? [], (li) =>
        li.textContent?.trim(),
      ),
    ).toEqual([...LANDING_WORDS.why.reasons]);
    const limits = why?.querySelector('details');
    expect(limits?.hasAttribute('open')).toBe(false);
    expect(limits?.querySelector('summary')?.textContent?.trim()).toBe(
      LANDING_WORDS.why.limits,
    );
    expect(limits?.querySelector('table')).not.toBeNull();
  });

  it('keeps Orbit’s documents out of the close: the footer that follows holds them', async () => {
    const { page } = await render();
    expect(page.querySelector('.lp-closing a')).toBeNull();
  });

  it('is one page, the short door, where it is given a door: its title, the link to the whole account by it, the ways in once, and no bar', async () => {
    const { page } = await render(false, false, {
      heading: 'What Orbit is said to be',
      about: { href: '/about', words: 'The whole account' },
      contact: null,
      note: 'The small print',
    });
    expect(page.querySelectorAll('.lp-s')).toHaveLength(1);
    expect(page.querySelector('h1')?.textContent?.trim()).toBe(
      'What Orbit is said to be',
    );
    const about = page.querySelector<HTMLAnchorElement>('.lp-door__text a');
    expect(about?.textContent?.trim()).toBe('The whole account');
    expect(about?.getAttribute('href')).toBe('/about');
    expect(page.querySelectorAll('.lp-door button')).toHaveLength(1);
    expect(page.querySelector('.lp-door__note')?.textContent).toBe(
      'The small print',
    );
    expect(page.querySelector('.lp-bar')).toBeNull();
    expect(page.querySelector('.lp-mini')).toBeNull();
    expect(page.querySelector('.lp-strip')?.hasAttribute('hidden')).toBe(true);
  });

  it('asks the shell to run edge to edge while it is drawn, and gives that back', async () => {
    const { fixture } = await render();
    const bleed = TestBed.inject(PageBleed);
    expect(bleed.on()).toBe(true);
    fixture.destroy();
    expect(bleed.on()).toBe(false);
  });
});
