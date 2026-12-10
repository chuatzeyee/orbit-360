import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InstrumentSignInComponent } from './instrument-sign-in.component';

// Whatever the page puts in the sheet: the sheet frames it without knowing what it holds.
@Component({
  selector: 'app-stand-in-form',
  template:
    '<form><label>Name<input name="first" /></label><button type="submit">Sign in</button></form>',
})
class StandInForm {}

@Component({
  imports: [InstrumentSignInComponent, StandInForm],
  template: `<app-instrument-sign-in
    [demonstration]="demonstration()"
    [contact]="contact()"
    [note]="note()"
    >@if (ways()) {
      <app-stand-in-form />
    }</app-instrument-sign-in
  >`,
})
class Host {
  readonly demonstration = input(true);
  readonly contact = input<string | null>(null);
  readonly note = input('');
  readonly ways = input(true);
}

const NOTE =
  'As a peer or a direct report, your answers are combined with the rest of that group, and shown only when three or more of you respond.';

/** What an element says, as it is read out: each piece of text in turn, on one line. */
function said(element: Element | null): string {
  if (!element) return '';
  const pieces: string[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) pieces.push(walker.currentNode.textContent ?? '');
  return pieces.join(' ').replace(/\s+/g, ' ').trim();
}

function render({
  ways = true,
  contact = null as string | null,
  demonstration = true,
} = {}) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentRef.setInput('ways', ways);
  fixture.componentRef.setInput('contact', contact);
  fixture.componentRef.setInput('note', NOTE);
  fixture.componentRef.setInput('demonstration', demonstration);
  fixture.detectChanges();
  return { page: fixture.nativeElement as HTMLElement };
}

describe('InstrumentSignInComponent', () => {
  it('names the product and the demonstration mode, then the one title, the lead and the small print', () => {
    const { page } = render();

    expect(said(page.querySelector('.brand-line'))).toBe(
      'Orbit Demonstration mode',
    );
    const headings = page.querySelectorAll('h1');
    expect(headings).toHaveLength(1);
    expect(said(headings[0])).toBe('Choose a person');
    expect(said(page.querySelector('.lead'))).toBe(
      'Every person and every answer here is invented, and what you change stays in this browser.',
    );
    expect(said(page.querySelector('.small-print'))).toBe(NOTE);
  });

  it('before the demonstration is chosen, names the product alone and asks only to sign in', () => {
    const { page } = render({ demonstration: false });

    expect(said(page.querySelector('.brand-line'))).toBe('Orbit');
    expect(said(page.querySelector('h1'))).toBe('Sign in');
    expect(said(page.querySelector('.lead'))).toBe(
      'Use your Google account, or look round with invented people first.',
    );
    expect(said(page)).not.toMatch(/Demonstration mode/);
  });

  it('is a section named by its title', () => {
    const { page } = render();

    const sheet = page.querySelector('section');
    expect(sheet?.getAttribute('aria-labelledby')).toBe(
      sheet?.querySelector('h1')?.id,
    );
  });

  it('draws the dial as decoration only, hidden from assistive technology', () => {
    const { page } = render();

    const dial = page.querySelector('app-tick-dial');
    expect(dial).not.toBeNull();
    expect(dial?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(page.querySelectorAll('app-tick-dial line.t')).toHaveLength(96);
    expect(page.querySelector('app-tick-dial .needle')).not.toBeNull();
  });

  it('frames the ways in the page supplies, and holds no other control or link', () => {
    const { page } = render();

    expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
    const outside = Array.from(
      page.querySelectorAll('a, button, input, select'),
    ).filter((control) => !control.closest('app-stand-in-form'));
    expect(outside).toEqual([]);
  });

  it('draws no control of its own where the page supplies none', () => {
    const { page } = render({ ways: false });

    expect(page.querySelectorAll('form, input, button')).toHaveLength(0);
  });

  it('shows the configured contact as a help line, as text, and none where none is configured', () => {
    expect(said(render({ contact: null }).page)).not.toMatch(/contact/i);

    const { page } = render({ contact: 'the HR service desk <b>on</b> 6123' });
    expect(said(page.querySelector('.help'))).toBe(
      'For help, contact the HR service desk <b>on</b> 6123.',
    );
    expect(page.querySelector('.help b')).toBeNull();
  });
});
