import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Renders one rating input for a test and gives the parts every rating input has. */
export function renderRating<T extends { value: { subscribe(fn: (v: number | null) => void): unknown } }>(
  component: Type<T>,
  inputs: Record<string, unknown> = {},
) {
  const fixture = TestBed.createComponent(component);
  const all = { label: 'Listens to other views before settling on an approach.', min: 1, max: 5, ...inputs };
  for (const [key, value] of Object.entries(all)) fixture.componentRef.setInput(key, value);
  const emitted: (number | null)[] = [];
  fixture.componentInstance.value.subscribe((value) => emitted.push(value));
  fixture.detectChanges();
  document.body.appendChild(fixture.nativeElement);
  const host = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    host,
    emitted,
    group: () => host.querySelector('[role="radiogroup"]') as HTMLElement,
    radios: () => Array.from(host.querySelectorAll<HTMLInputElement>('input[type="radio"]')),
    caption: () => (host.querySelector('.cap') as HTMLElement).textContent?.trim(),
    captionIcon: () => host.querySelector('.cap svg use')?.getAttribute('href') ?? null,
    choose: (index: number) => {
      const radio = host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[index];
      radio.click();
      fixture.detectChanges();
    },
  };
}

/** A figure bound to its neighbours by no-break spaces, as the captions print it. */
export const bound = (text: string) => text.replace(/ /g, '\u00a0');

export const FREQUENCY = ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'];
export const frequencyWords = (value: number) => FREQUENCY[value - 1];
