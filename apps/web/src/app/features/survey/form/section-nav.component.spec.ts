import type { SectionId, SectionProgress } from '@orbit360/contract';
import { SECTION_ONE, SECTION_TWO } from '../testing/version.fixture';
import { allSaid, found, render } from '../testing/render';
import { SectionNavComponent } from './section-nav.component';

const THIRD = 'c0000000-0000-4000-8000-000000000003' as SectionId;

const SECTIONS: readonly SectionProgress[] = [
  {
    sectionId: SECTION_ONE,
    name: 'Working with others',
    answered: 2,
    required: 2,
    answeredCount: 4,
    questionCount: 4,
  },
  {
    sectionId: SECTION_TWO,
    name: 'Delivering outcomes',
    answered: 1,
    required: 3,
    answeredCount: 2,
    questionCount: 5,
  },
  {
    sectionId: THIRD,
    name: 'In your words',
    answered: 0,
    required: 0,
    answeredCount: 0,
    questionCount: 2,
  },
];

function draw(current: SectionId = SECTION_TWO) {
  const fixture = render(SectionNavComponent, { sections: SECTIONS, current });
  const chosen: SectionId[] = [];
  fixture.componentInstance.sectionChange.subscribe((id) => chosen.push(id));
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, chosen };
}

describe('SectionNavComponent: the list of sections', () => {
  it('lists every section by name, in order, and reports the current one', () => {
    const { root } = draw();

    expect(allSaid(root, '.sec-list .step-name')).toEqual([
      'Working with others',
      'Delivering outcomes',
      'In your words',
    ]);
    const current = found(root, '.sec-list [aria-current="step"]');
    expect(current.textContent).toContain('Delivering outcomes');
    expect(found(root, 'nav').getAttribute('aria-label')).toBe('Sections');
  });

  it('says each section’s state in words, from every question answered and not from where the rater is', () => {
    const { root } = draw(THIRD);

    expect(allSaid(root, '.sec-list .s')).toEqual([
      '4 of 4',
      '2 of 5',
      '0 of 2',
    ]);
    // Complete is drawn with a tick as well as said; a section passed is not ticked for that.
    expect(
      Array.from(root.querySelectorAll('.sec-list .s'), (state) =>
        state.classList.contains('done'),
      ),
    // A section of optional questions only is not complete before they are answered.
    ).toEqual([true, false, false]);
  });

  it('goes directly to any section, the last included', () => {
    const { root, chosen } = draw(SECTION_ONE);

    root.querySelectorAll<HTMLButtonElement>('.sec-list button')[2].click();

    expect(chosen).toEqual([THIRD]);
  });

  it('at a narrow width the same move is made from one select, which names the section and its place', () => {
    const { root, chosen } = draw(SECTION_ONE);
    const select = found<HTMLSelectElement>(root, 'select');

    expect(allSaid(select, 'option')[1]).toBe('2 of 3: Delivering outcomes');
    select.value = SECTION_TWO;
    select.dispatchEvent(new Event('change'));

    expect(chosen).toEqual([SECTION_TWO]);
  });
});
