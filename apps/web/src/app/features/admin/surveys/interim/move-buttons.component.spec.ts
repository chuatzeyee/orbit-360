import { control, render, said } from '../testing/render.testing';
import { MoveButtonsComponent } from './move-buttons.component';

function draw(position: number, count = 3) {
  const fixture = render(MoveButtonsComponent, { name: 'question 3, Communicates clearly', said: 'Communicates clearly', position, count });
  const root = fixture.nativeElement as HTMLElement;
  const moves: number[] = [];
  fixture.componentInstance.moved.subscribe((by) => moves.push(by));
  return { fixture, root, moves, up: () => control(root, 'Move up'), down: () => control(root, 'Move down') };
}

describe('MoveButtonsComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('offers "Move up" and "Move down" as buttons whose names include their item', () => {
    const { up, down } = draw(2);

    expect(up().getAttribute('aria-label')).toBe('Move up, question 3, Communicates clearly');
    expect(down().getAttribute('aria-label')).toBe('Move down, question 3, Communicates clearly');
    expect(up().tagName).toBe('BUTTON');
  });

  it('moves the item one place and announces its new position', () => {
    const { fixture, root, moves, up } = draw(3);

    up().click();
    fixture.detectChanges();

    expect(moves).toEqual([-1]);
    expect(said(root.querySelector('[role="status"]'))).toBe('Communicates clearly moved to position 2 of 3.');
  });

  it('keeps focus on the button of the item moved', async () => {
    const { fixture, down } = draw(1);
    down().focus();

    down().click();
    fixture.componentRef.setInput('position', 2);
    await fixture.whenStable();

    expect(document.activeElement).toBe(down());
  });

  it('keeps the first item’s "Move up" and the last item’s "Move down" in place, unavailable, so the tab order does not change', () => {
    const first = draw(1);
    const last = draw(3);

    expect(first.up().getAttribute('aria-disabled')).toBe('true');
    expect(first.down().getAttribute('aria-disabled')).toBeNull();
    expect(last.down().getAttribute('aria-disabled')).toBe('true');

    first.up().click();
    expect(first.moves).toEqual([]);
  });
});
