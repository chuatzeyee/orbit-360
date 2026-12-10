import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PAGE_HEADER } from './page-header.component';

@Component({
  imports: [PAGE_HEADER],
  template: `
    <app-page-header
      [heading]="heading()"
      [lede]="lede()"
      [loading]="loading()"
      loadingLabel="Loading your surveys"
    >
      <p appPageLocator class="side">Year-end 360 review 2026</p>
      @if (action()) {
        <div appPageAside><button type="button" class="btn primary">New survey</button></div>
      }
    </app-page-header>
  `,
})
class HostComponent {
  readonly heading = signal('Two things need your feedback by 4 Dec 2026.');
  readonly lede = signal('You are reviewing four people and yourself.');
  readonly loading = signal(false);
  readonly action = signal(false);
}

describe('page header', () => {
  function render(set: (host: HostComponent) => void = () => undefined) {
    const fixture = TestBed.createComponent(HostComponent);
    set(fixture.componentInstance);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-page-header') as HTMLElement;
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens with exactly one main heading, in the headline role, holding the sentence', () => {
    const header = render();
    const headings = header.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(headings[0].classList.contains('headline')).toBe(true);
    expect(headings[0].textContent?.trim()).toBe('Two things need your feedback by 4 Dec 2026.');
    expect(header.querySelector('h2, h3')).toBeNull();
  });

  it('holds a plain title on a page that is a place to work', () => {
    const header = render((host) => {
      host.heading.set('Surveys');
      host.lede.set('7 surveys. 2 are drafts.');
    });
    expect(header.querySelector('h1')?.textContent?.trim()).toBe('Surveys');
    expect(header.querySelector('.lede')?.textContent?.trim()).toBe('7 surveys. 2 are drafts.');
  });

  it('sets the lede beneath the heading, in the measure, and none when there is none', () => {
    const header = render();
    expect(header.querySelector('.c > h1 + .lede')?.textContent?.trim()).toBe(
      'You are reviewing four people and yourself.',
    );
    expect(render((host) => host.lede.set('')).querySelector('.lede')).toBeNull();
  });

  it('hangs the locator in the margin', () => {
    expect(render().querySelector('.m')?.textContent?.trim()).toBe('Year-end 360 review 2026');
  });

  it('has a third column only when something is given for it', () => {
    const without = render();
    expect(without.classList.contains('row')).toBe(true);
    expect(without.classList.contains('r3')).toBe(false);
    expect(without.querySelector('.a')).toBeNull();
    const withAction = render((host) => host.action.set(true));
    expect(withAction.classList.contains('r3')).toBe(true);
    expect(withAction.querySelector('.a button')?.textContent?.trim()).toBe('New survey');
  });

  it('while loading, a placeholder stands for the sentence and nothing is a heading', () => {
    const header = render((host) => host.loading.set(true));
    expect(header.querySelector('h1')).toBeNull();
    expect(header.querySelector('[aria-busy="true"] .skel')).not.toBeNull();
    expect(header.textContent).not.toContain('Two things need your feedback');
    expect(header.textContent?.trim().startsWith('Loading')).toBe(false);
  });

  it('a page that has no heading to give yet shows the placeholder, never an empty main heading', () => {
    const header = render((host) => {
      host.heading.set('');
      host.lede.set('');
    });
    expect(header.querySelector('h1')).toBeNull();
    expect(header.querySelector('[aria-busy="true"] .skel')).not.toBeNull();
  });
});

@Component({
  imports: [PAGE_HEADER],
  template: `
    <app-page-header heading="Engineering 360, Q3 2026" icon="cycle" tone="amber">
      <span appPageStatus class="status-pill">Active</span>
      <div appPageMeta><span>Ends 11 Dec 2026</span></div>
      <div appPageActions><button type="button" class="btn">Open the cycle</button></div>
    </app-page-header>
  `,
})
class FullHostComponent {}

describe('page header, Luminous anatomy', () => {
  function render() {
    const fixture = TestBed.createComponent(FullHostComponent);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-page-header') as HTMLElement;
  }

  it('draws the area icon in a tile of the area hue, as decoration, beside the status pills', () => {
    const header = render();
    const tile = header.querySelector('.badges > .tile') as HTMLElement;

    expect(tile.style.getPropertyValue('--tw')).toBe('var(--amber-wash)');
    expect(tile.style.getPropertyValue('--td')).toBe('var(--amber-deep)');
    expect(tile.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(header.querySelector('.badges .status-pill')?.textContent?.trim()).toBe('Active');
  });

  it('sets the meta row under the title, and the actions in their own column at the right', () => {
    const header = render();

    expect(header.querySelector('.c > h1 + .meta')?.textContent?.trim()).toBe('Ends 11 Dec 2026');
    expect(header.classList.contains('has-acts')).toBe(true);
    expect(header.querySelector('.acts button')?.textContent?.trim()).toBe('Open the cycle');
  });

  it('has no tile, meta or actions column when none is given', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('app-page-header') as HTMLElement;

    expect(header.querySelector('.badges, .meta, .acts')).toBeNull();
    expect(header.classList.contains('has-acts')).toBe(false);
  });
});
