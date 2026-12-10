import type { Type } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

// What the component specs of the administration console share. Test sources only.

/** A component drawn with its inputs, inside a router that has no page of its own. */
export function render<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>> = {},
  providers: readonly unknown[] = [],
): ComponentFixture<T> {
  // A spec may draw more than once in one test: each drawing starts afresh.
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...(providers as [])],
  });
  const fixture = TestBed.createComponent(component);
  // In the document before it is first drawn, so that focus can be given as it is drawn.
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture;
}

/**
 * What an element says, as it is read out: each piece of its text in turn, on one
 * line, with plain spaces.
 */
export function said(element: Node | null | undefined): string {
  if (!element) {
    return '';
  }
  const pieces: string[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  if (element.nodeType === Node.TEXT_NODE) {
    pieces.push(element.textContent ?? '');
  }
  while (walker.nextNode()) {
    pieces.push(walker.currentNode.textContent ?? '');
  }
  return pieces
    .join(' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What each of the elements that match says. */
export function allSaid(root: ParentNode, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), said);
}

/** Lets every promise that is ready settle, and the page draw what followed. */
export async function settle(
  fixture: ComponentFixture<unknown>,
): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

/**
 * The unit runner's document does not open a dialog. These stand-ins set and clear the
 * open state as the platform does; that a browser really holds focus inside is seen in
 * the browser checks.
 */
export function standInForModalDialogs(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
