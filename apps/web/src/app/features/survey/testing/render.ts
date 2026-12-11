import type { Type } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NO_NOTICE } from '../../data-protection/testing/no-notice';

// What the component specs of this feature share. Test sources only.

/** A component drawn with its inputs, inside a router that has no page of its own. */
export function render<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>> = {},
  providers: readonly unknown[] = [],
): ComponentFixture<T> {
  // A spec may draw more than once in one test: each drawing starts afresh.
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), NO_NOTICE, ...(providers as [])],
  });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  // On the page before it is first drawn, so that what takes focus when it appears can.
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  return fixture;
}

/** What an element says, as a person reads it: one line, with plain spaces. */
export function said(element: Element | null | undefined): string {
  return (element?.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What each of the elements that match says. */
export function allSaid(root: ParentNode, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), said);
}

/** The first element that matches, or a failure that names what was missing. */
export function found<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`nothing matches ${selector}`);
  }
  return element;
}

/** The first button or link whose words are these. */
export function control(root: ParentNode, words: string): HTMLElement {
  const match = Array.from(
    root.querySelectorAll<HTMLElement>('button, a'),
  ).find((element) => said(element) === words);
  if (!match) {
    throw new Error(`no button or link says "${words}"`);
  }
  return match;
}

/** Lets every promise that is ready settle, and the page draw what followed. */
export async function settle(
  fixture: ComponentFixture<unknown>,
): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}
