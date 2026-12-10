import type { Type } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

// What the component specs of survey authoring share. Test sources only.

/** A component drawn with its inputs, inside a router that has no page of its own. */
export function render<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>> = {},
  providers: readonly unknown[] = [],
  /** What must be in place before the component is made: a store opened, for one. */
  prepare: () => void = () => undefined,
): ComponentFixture<T> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...(providers as [])],
  });
  prepare();
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  // In the document before it is first drawn, as a page is: what takes focus then can.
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

/** The button or link whose words are exactly these. */
export function control(root: ParentNode, words: string): HTMLElement {
  const match = Array.from(
    root.querySelectorAll<HTMLElement>('button, a'),
  ).find((element) => said(element) === words);
  if (!match) {
    throw new Error(`no button or link says "${words}"`);
  }
  return match;
}

/** Types into a field as a person would: the value, then the event the page listens for. */
export function type(
  field: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Lets every promise that is ready settle, and the page draw what followed. */
export async function settle(
  fixture: ComponentFixture<unknown>,
): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

/**
 * The unit runner's document does not open a dialog. This sets and clears the open
 * attribute as the platform does; that a browser really holds focus inside is the design system feature's
 * own browser check of the shared dialog.
 */
export function letDialogsOpen(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
