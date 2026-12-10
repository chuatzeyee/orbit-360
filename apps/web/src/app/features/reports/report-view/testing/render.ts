// Test support only: what the specs of the report's parts share.
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RateeReportDetail, ReportBlockView } from '@orbit360/contract';

/** A component drawn once with the inputs given. */
export function render<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>>,
): HTMLElement {
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

// Elements that run on within a line. Every other element starts a line of its own, and
// its words are apart from its neighbours' whatever white space the template holds.
const WITHIN_A_LINE = new Set(['SPAN', 'B', 'I', 'U', 'A', 'EM', 'STRONG']);

function read(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }
  const inside = Array.from(node.childNodes, read).join('');
  return WITHIN_A_LINE.has((node as Element).tagName.toUpperCase())
    ? inside
    : ` ${inside} `;
}

/** The words of an element as a person reads them: line by line, runs of white space as one space. */
export function words(element: Element | null | undefined): string {
  return element ? read(element).replace(/\s+/g, ' ').trim() : '';
}

export function wordsOf(root: ParentNode, selector: string): readonly string[] {
  return Array.from(root.querySelectorAll(selector), words);
}

/** The block of a fixture's layout of one kind; a fixture without it is a fault of the spec. */
export function laidOut<K extends ReportBlockView['kind']>(
  report: RateeReportDetail,
  kind: K,
): Extract<ReportBlockView, { kind: K }> {
  const block = report.layout.blocks.find(
    (candidate): candidate is Extract<ReportBlockView, { kind: K }> =>
      candidate.kind === kind,
  );
  if (!block) {
    throw new Error(`the fixture's layout has no ${kind} block`);
  }
  return block;
}
