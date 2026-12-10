import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StatusComponent, StatusKind, StatusShape } from './status.component';

@Component({
  imports: [StatusComponent],
  template: `<app-status [shape]="shape()">{{ word() }}</app-status>`,
})
class HostComponent {
  readonly shape = signal<StatusShape>('hollow');
  readonly word = signal('Not started');
}

describe('status mark', () => {
  function render(shape: StatusShape, word: string) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.shape.set(shape);
    fixture.componentInstance.word.set(word);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-status') as HTMLElement;
  }

  it.each([
    ['hollow', 'Not started', '#i-not-started'],
    ['half', 'In progress', '#i-in-progress'],
    ['filled', 'Submitted', '#i-submitted'],
    ['alert', 'Failed', '#i-warning'],
  ] as const)('the %s shape draws its icon beside the word "%s"', (shape, word, icon) => {
    const mark = render(shape, word);
    expect(mark.querySelector('svg use')?.getAttribute('href')).toBe(icon);
    expect(mark.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(mark.textContent?.trim()).toBe(word);
  });

  it('an archived record is plain text without a shape', () => {
    const mark = render('plain', 'Archived');
    expect(mark.querySelector('svg')).toBeNull();
    expect(mark.textContent?.trim()).toBe('Archived');
  });

  it('is a shape and a word in the one status style, a pill', () => {
    expect(Array.from(render('hollow', 'Draft').classList)).toEqual(['state']);
    expect(Array.from(render('half', 'Active').classList)).toEqual(['state']);
    expect(Array.from(render('filled', 'Closed').classList).sort()).toEqual(['good', 'state']);
    expect(Array.from(render('alert', 'Failed').classList).sort()).toEqual(['bad', 'state']);
    expect(Array.from(render('plain', 'Archived').classList).sort()).toEqual(['plain', 'state']);
  });

  it('Luminous 3.3 a status pill takes the wash and deep of its shape', () => {
    const mark = render('half', 'In progress');
    expect(mark.style.getPropertyValue('--tw')).toBe('var(--amber-wash)');
    expect(mark.style.getPropertyValue('--td')).toBe('var(--amber-deep)');
  });

  it('takes no focus: it is not a control', () => {
    const mark = render('filled', 'Published');
    expect(mark.hasAttribute('tabindex')).toBe(false);
    expect(mark.querySelector('button, a')).toBeNull();
  });
});

@Component({
  imports: [StatusComponent],
  template: `<app-status [kind]="kind()">{{ word() }}</app-status>`,
})
class KindHostComponent {
  readonly kind = signal<StatusKind>('draft');
  readonly word = signal('Draft');
}

describe('status kind', () => {
  function render(kind: StatusKind, word: string) {
    const fixture = TestBed.createComponent(KindHostComponent);
    fixture.componentInstance.kind.set(kind);
    fixture.componentInstance.word.set(word);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-status') as HTMLElement;
  }

  it.each([
    ['draft', 'Draft', '#i-edit', 'slate'],
    ['closed', 'Closed', '#i-closed', 'amber'],
    ['released', 'Released', '#i-released', 'emerald'],
    ['not-started', 'Not started', '#i-not-started', 'rose'],
    ['archived', 'Archived', '#i-archive', 'slate'],
  ] as const)('%s draws its own icon and hue', (kind, word, icon, tone) => {
    const mark = render(kind, word);
    expect(mark.querySelector('svg use')?.getAttribute('href')).toBe(icon);
    expect(mark.style.getPropertyValue('--td')).toBe(`var(--${tone}-deep)`);
    expect(mark.textContent?.trim()).toBe(word);
  });

  it('active shows a live dot in place of an icon, hidden from assistive technology', () => {
    const mark = render('active', 'Active');
    expect(mark.querySelector('svg')).toBeNull();
    expect(mark.querySelector('.live')?.getAttribute('aria-hidden')).toBe('true');
  });
});
