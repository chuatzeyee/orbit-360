import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NeueBarComponent } from './neue-bar.component';
import { type GroupsRow, NeueGroupsComponent } from './neue-groups.component';
import { NeuePairComponent } from './neue-pair.component';
import { NeueQuoteComponent } from './neue-quote.component';
import { NeueTicksComponent } from './neue-ticks.component';

function draw<T>(type: new () => T, inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(type);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('the bar of a scale', () => {
  it('draws a track, a tick a step and a mark held between its ends', () => {
    const bar = draw(NeueBarComponent, { at: 1.4, steps: 5, o: 3 });
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.querySelector('.nv-bar__track')?.getAttribute('data-o')).toBe(
      '3',
    );
    expect(bar.querySelectorAll('.nv-bar__steps i')).toHaveLength(5);
    const mark = bar.querySelector<HTMLElement>('.nv-bar__at');
    expect(mark?.style.getPropertyValue('--nv-at')).toBe('1');
  });

  it('draws no mark where there is no figure', () => {
    expect(
      draw(NeueBarComponent, { at: null }).querySelector('.nv-bar__at'),
    ).toBeNull();
    expect(
      draw(NeueBarComponent, { at: Number.NaN }).querySelector('.nv-bar__at'),
    ).toBeNull();
  });
});

describe('self beside others on one track', () => {
  it('draws the others mark filled and the own mark outlined', () => {
    const pair = draw(NeuePairComponent, { others: 0.75, self: 0.5, o: 2 });
    const marks = Array.from(pair.querySelectorAll<HTMLElement>('.nv-bar__at'));
    expect(marks).toHaveLength(2);
    expect(marks[0].classList.contains('nv-bar__at--self')).toBe(true);
    expect(marks[0].style.getPropertyValue('--nv-at')).toBe('0.5');
    expect(marks[1].style.getPropertyValue('--nv-at')).toBe('0.75');
    for (const el of Array.from(pair.querySelectorAll('[data-in]'))) {
      expect(el.getAttribute('data-o')).toMatch(/^\d+$/);
    }
  });

  it('draws others alone where the person gave no rating of their own', () => {
    const pair = draw(NeuePairComponent, { others: 0.6, self: null });
    expect(pair.querySelectorAll('.nv-bar__at')).toHaveLength(1);
    expect(pair.querySelector('.nv-bar__at--self')).toBeNull();
  });

  it('draws no mark at all where nothing is shown', () => {
    const pair = draw(NeuePairComponent, { others: null, self: null });
    expect(pair.querySelector('.nv-bar__at')).toBeNull();
    expect(pair.querySelector('.nv-bar__track')).not.toBeNull();
  });
});

describe('one comment', () => {
  it('is drawn as text, never as markup', () => {
    const written = 'Fine <b>work</b> & more\nsecond line';
    const quote = draw(NeueQuoteComponent, { text: written });
    expect(quote.querySelector('blockquote p')?.textContent).toBe(written);
    expect(quote.querySelector('b')).toBeNull();
  });
});

describe('a strip of ticks', () => {
  it('is one line up to ten', () => {
    const strip = draw(NeueTicksComponent, { n: 10 });
    expect(strip.children).toHaveLength(10);
    expect(strip.classList.contains('nv-ticks--block')).toBe(false);
  });

  it('stacks a larger count in a block ten wide', () => {
    const strip = draw(NeueTicksComponent, { n: 23, variant: 'tall' });
    expect(strip.children).toHaveLength(23);
    expect(strip.classList.contains('nv-ticks--block')).toBe(true);
    expect(strip.classList.contains('nv-ticks--tall')).toBe(true);
  });
});

@Component({
  imports: [NeueGroupsComponent],
  template: `<app-neue-groups
    [rows]="rows"
    caption="Who answered"
    groupHeader="Group"
    countHeader="Responses"
  />`,
})
class HostComponent {
  rows: readonly GroupsRow[] = [
    {
      group: 'PEER',
      label: 'Peers',
      state: 'shown',
      count: '14',
      detail: null,
      ticks: 14,
      carry: 'who-2',
    },
    {
      group: 'DIRECT_REPORT',
      label: 'Direct reports',
      state: 'withheld',
      count: 'Not shown',
      detail: 'Fewer than three responded',
      ticks: null,
      carry: 'who-3',
    },
  ];
}

describe('the table of who answered', () => {
  it('stacks the ticks of a large group, and gives a group not shown no tick and no figure', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.nv-ticks--block')?.children).toHaveLength(
      14,
    );
    expect(rows[0].querySelector('[data-count]')?.textContent).toBe('14');
    expect(rows[1].getAttribute('data-state')).toBe('withheld');
    expect(rows[1].querySelector('.nv-ticks')).toBeNull();
    expect(rows[1].querySelector('[data-count]')).toBeNull();
    expect(rows[1].textContent).not.toMatch(/\d/);
  });
});
