import { TestBed } from '@angular/core/testing';
import type {
  AnonymousGroupWithheld,
  WithheldMarker,
} from '@orbit360/contract';
import { NotShownComponent } from './not-shown.component';

type Inputs = Partial<{ reassure: boolean }>;

function render(
  marker: WithheldMarker | AnonymousGroupWithheld,
  inputs: Inputs = {},
): HTMLElement {
  const fixture = TestBed.createComponent(NotShownComponent);
  fixture.componentRef.setInput('marker', marker);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const GROUP: AnonymousGroupWithheld = {
  raterGroupType: 'PEER',
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_RESPONSES',
  minimum: 3,
};

const QUESTION: WithheldMarker = {
  raterGroupType: 'DIRECT_REPORT',
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_ANSWERS',
  minimum: 3,
};

const words = (block: HTMLElement) =>
  Array.from(block.querySelectorAll('p')).map((line) =>
    line.textContent?.replace(/\s+/g, ' ').trim(),
  );

describe('NotShownComponent', () => {
  it('says "Not shown" and gives the reason for a group in one sentence', () => {
    expect(words(render(GROUP))).toEqual([
      'Not shown',
      'Fewer than three peers responded, so nothing from this group is shown.',
    ]);
  });

  it('gives the reason for a question within a shown group', () => {
    expect(words(render(QUESTION))).toEqual([
      'Not shown',
      'Fewer than three direct reports answered this question.',
    ]);
  });

  it('uses the cycle’s own minimum', () => {
    expect(words(render({ ...GROUP, minimum: 5 }))[1]).toBe(
      'Fewer than five peers responded, so nothing from this group is shown.',
    );
  });

  it('holds no digit: it has no input for a count, and the minimum is a word', () => {
    for (const marker of [GROUP, QUESTION, { ...GROUP, minimum: 10 }]) {
      expect(render(marker, { reassure: true }).textContent).not.toMatch(/\d/);
    }
  });

  it('is not an alert, and its lock is decoration', () => {
    const block = render(GROUP);

    expect(block.getAttribute('role')).toBeNull();
    expect(block.querySelector('[role="alert"], [aria-live]')).toBeNull();
    expect(block.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('adds, where asked, that this is not an error', () => {
    expect(words(render(QUESTION, { reassure: true }))[1]).toBe(
      'Fewer than three direct reports answered this question. This is not an error, and nothing is missing from the report.',
    );
  });
});
