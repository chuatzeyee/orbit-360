import type { Type } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  type Routes,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { ErrorCode } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';

// What the specs of the cycle screens share: the fixtures, and the helpers that draw a
// component or open a page by its address. Test sources only.

export * from './cycle.fixtures';

/** A refusal as the access layer hands it over. */
export function aRefusal(
  code: ErrorCode,
  details?: unknown,
  status = 409,
): ApiFailure {
  return new ApiFailure(
    status,
    code,
    'A sentence from the server.',
    details,
    'req-0001',
  );
}

/** A component drawn with its inputs, inside a router that knows the routes given. */
export function render<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>> = {},
  providers: readonly unknown[] = [],
  routes: Routes = [],
): ComponentFixture<T> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter(routes), ...(providers as [])],
  });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  return fixture;
}

/** What an element says, as a person reads it: one line, with plain spaces. */
export function said(element: Element | null | undefined): string {
  // What is hidden from assistive technology (initials discs, icons) is not read.
  const read = element?.cloneNode(true) as Element | undefined;
  read?.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  // Text in separate elements is read as separate words.
  const words: string[] = [];
  const walker = read?.ownerDocument.createTreeWalker(read, NodeFilter.SHOW_TEXT);
  while (walker?.nextNode()) words.push(walker.currentNode.textContent ?? '');
  return words
    .join(' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What each of the elements that match says. */
export function allSaid(root: ParentNode, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), said);
}

/** The button or link whose words, or whose name for assistive technology, are these. */
export function control(root: ParentNode, name: string): HTMLElement {
  const found = Array.from(
    root.querySelectorAll<HTMLElement>('button, a'),
  ).find(
    (candidate) =>
      said(candidate) === name || candidate.getAttribute('aria-label') === name,
  );
  if (!found) {
    throw new Error(`No button or link reads "${name}".`);
  }
  return found;
}

/** Lets every promise that is ready settle, and the page draw what followed. */
export async function settle(
  fixture: ComponentFixture<unknown>,
): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

/** A page opened by its address, as the router shows it. */
export interface Visit {
  readonly harness: RouterTestingHarness;
  /** Everything the router drew. */
  readonly page: HTMLElement;
  /** Lets what is ready settle, and the page draw what followed. */
  settle(): Promise<void>;
}

export async function visit(
  url: string,
  routes: Routes,
  providers: readonly unknown[] = [],
): Promise<Visit> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    // As the application has it: a page takes its route's parameters as inputs.
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      ...(providers as []),
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  const page = harness.fixture.nativeElement as HTMLElement;
  document.body.appendChild(page);
  const settleAll = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  await settleAll();
  return { harness, page, settle: settleAll };
}

/** The unit runner's document does not open a dialog: these set and clear `open` as the platform does. */
export function dialogsOpenAndClose(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

/** The dialog that is open, if one is. */
export function openDialog(root: ParentNode): HTMLDialogElement | null {
  return root.querySelector<HTMLDialogElement>('dialog[open]');
}
