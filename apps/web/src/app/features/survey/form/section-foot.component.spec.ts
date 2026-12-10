import type { SectionId } from '@orbit360/contract';
import { SECTION_ONE, SECTION_TWO } from '../testing/version.fixture';
import { control, render, said } from '../testing/render';
import {
  SectionFootComponent,
  type SectionRef,
} from './section-foot.component';

const BEFORE: SectionRef = { id: SECTION_ONE, name: 'Technical judgement' };
const AFTER: SectionRef = { id: SECTION_TWO, name: 'Communicating clearly' };

function draw(previous: SectionRef | null, next: SectionRef | null) {
  const fixture = render(SectionFootComponent, { previous, next });
  const moves: SectionId[] = [];
  fixture.componentInstance.go.subscribe((id) => moves.push(id));
  return { root: fixture.nativeElement as HTMLElement, moves };
}

describe('SectionFootComponent: the moves at the foot of a section', () => {
  it('each control that moves on names where it leads', () => {
    const { root } = draw(BEFORE, AFTER);

    expect(Array.from(root.querySelectorAll('button'), said)).toEqual([
      'Back to Technical judgement',
      'Continue to Communicating clearly',
    ]);
  });

  it('moves to the next section and back to the previous one', () => {
    const { root, moves } = draw(BEFORE, AFTER);

    control(root, 'Continue to Communicating clearly').click();
    control(root, 'Back to Technical judgement').click();

    expect(moves).toEqual([SECTION_TWO, SECTION_ONE]);
  });

  it('the first section has no way back and the last no way on: no control that does nothing', () => {
    expect(
      Array.from(draw(null, AFTER).root.querySelectorAll('button'), said),
    ).toEqual(['Continue to Communicating clearly']);
    expect(
      Array.from(draw(BEFORE, null).root.querySelectorAll('button'), said),
    ).toEqual(['Back to Technical judgement']);
  });
});
