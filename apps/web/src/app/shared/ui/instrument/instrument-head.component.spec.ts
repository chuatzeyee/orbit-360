import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HeadMeta, InstrumentHeadComponent } from './instrument-head.component';

const META: readonly HeadMeta[] = [
  { text: 'Active, day 13 of 28', tone: 'live' },
  { text: 'Closes Friday 12 December, 15 days left' },
  { text: 'Thursday 27 November 2026', tone: 'muted' },
];

@Component({
  imports: [InstrumentHeadComponent],
  template: `
    <app-instrument-head title="Team 360, Q4 2026" [meta]="meta">
      <button actions type="button">Open the cycle</button>
      <button actions type="button">Email 23 reviewers</button>
    </app-instrument-head>
  `,
})
class PageWithActions {
  meta = META;
}

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(InstrumentHeadComponent);
  const all = { title: 'Team 360, Q4 2026', ...inputs };
  for (const [key, value] of Object.entries(all))
    fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('instrument page head', () => {
  it('says the title as the one h1', () => {
    const head = render();
    expect(head.querySelectorAll('h1')).toHaveLength(1);
    expect(head.querySelector('h1')?.textContent?.trim()).toBe(
      'Team 360, Q4 2026',
    );
  });

  it('says each phrase of the strip in turn, the live one and the muted one marked', () => {
    const head = render({ meta: META });
    const phrases = Array.from(head.querySelectorAll('.sub span'));
    expect(phrases.map((p) => p.textContent?.trim())).toEqual([
      'Active, day 13 of 28',
      'Closes Friday 12 December, 15 days left',
      'Thursday 27 November 2026',
    ]);
    expect(phrases.map((p) => p.className)).toEqual(['live', '', 'muted']);
  });

  it('has no strip when there is nothing to say under the title', () => {
    expect(render().querySelector('.sub')).toBeNull();
  });

  it('places the page actions at the end of the line, in order', () => {
    const fixture = TestBed.createComponent(PageWithActions);
    fixture.detectChanges();
    const actions = Array.from(
      fixture.nativeElement.querySelectorAll('.actions button'),
      (b: Element) => b.textContent?.trim(),
    );
    expect(actions).toEqual(['Open the cycle', 'Email 23 reviewers']);
  });
});
