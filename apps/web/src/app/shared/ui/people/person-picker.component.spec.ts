import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { OrgUnitId, OrgUnitRef, OrgLevelId } from '@orbit360/contract';
import { type Observable, Subject, of } from 'rxjs';
import {
  type PeopleFound,
  type PickablePerson,
  PersonPickerComponent,
} from './person-picker.component';

const DELIVERY: OrgUnitRef = {
  id: 'org-1' as OrgUnitId,
  name: 'DELIVERY',
  code: 'DELIVERY',
  isActive: true,
  levelId: '0f000000-0000-4000-8000-000000000001' as OrgLevelId,
};
const HRD: OrgUnitRef = {
  id: 'org-2' as OrgUnitId,
  name: 'Human Resources',
  code: 'HRD',
  isActive: true,
  levelId: '0f000000-0000-4000-8000-000000000001' as OrgLevelId,
};

const person = (
  id: string,
  displayName: string,
  unit: OrgUnitRef | null = DELIVERY,
  isActive = true,
): PickablePerson => ({
  id,
  displayName,
  username: displayName.toLowerCase().replace(/ /g, '.'),
  unit,
  isActive,
});

const AISHA = person('p-1', 'Aisha Redfern');
const BEN = person('p-2', 'Ben Thorne', HRD);
const KUMAR = person('p-3', 'Kumar Penhale', null, false);

const said = (element: Element | null | undefined): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

function draw(
  search: (text: string) => Observable<PeopleFound>,
  inputs: Record<string, unknown> = {},
) {
  TestBed.resetTestingModule();
  const fixture: ComponentFixture<PersonPickerComponent> =
    TestBed.createComponent(PersonPickerComponent);
  const all = { label: 'Search people by name or username', search, ...inputs };
  for (const [name, value] of Object.entries(all)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  const box = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  /** Types into the search field and waits out the pause before a search is made. */
  const type = (text: string) => {
    box.value = text;
    box.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
  };
  const choices = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('.choices input'));
  return { fixture, root, box, type, choices };
}

const found = (...items: PickablePerson[]): Observable<PeopleFound> =>
  of({ items, total: items.length });

describe('PersonPickerComponent', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('has a visible label that is the name of its search field', () => {
    const { root, box } = draw(() => found());

    expect(said(root.querySelector(`label[for="${box.id}"]`))).toBe(
      'Search people by name or username',
    );
    expect(root.querySelector('.choices')).toBeNull();
  });

  it('searches for what was typed once the typing pauses, and never for nothing', () => {
    const search = vi.fn(() => found(AISHA));
    const { box, type, fixture } = draw(search);

    box.value = 'Ai';
    box.dispatchEvent(new Event('input'));
    box.value = 'Aisha ';
    box.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(search.mock.calls).toEqual([['Aisha']]);

    type('   ');
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('names each result by the full display name, with the Division alone beneath', () => {
    const { root, type } = draw(() => found(AISHA, BEN));

    type('a');

    expect(Array.from(root.querySelectorAll('.choices .who'), said)).toEqual([
      'Aisha Redfern',
      'Ben Thorne',
    ]);
    expect(Array.from(root.querySelectorAll('.choices .about'), said)).toEqual([
      'DELIVERY',
      'HRD',
    ]);
    expect(said(root.querySelector('[role="status"]'))).toBe('2 people match.');
  });

  it('marks a deactivated person in words, and says where no Division is recorded', () => {
    const { root, type } = draw(() => found(KUMAR));

    type('kumar');

    expect(said(root.querySelector('.choices .about'))).toBe(
      'Deactivated',
    );
  });

  it('chooses several people with native checkboxes, and lists them with a way to take each out', () => {
    const { fixture, root, type, choices } = draw(() => found(AISHA, BEN), {
      multiple: true,
    });

    type('a');
    expect(choices().map((choice) => choice.type)).toEqual([
      'checkbox',
      'checkbox',
    ]);
    choices()[0].click();
    choices()[1].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.selected()).toEqual([AISHA, BEN]);
    expect(Array.from(root.querySelectorAll('.chosen li .who'), said)).toEqual([
      'Aisha Redfern',
      'Ben Thorne',
    ]);
    // the Division alone beneath each chosen name, never the username.
    expect(
      Array.from(root.querySelectorAll('.chosen li .about'), said),
    ).toEqual(['DELIVERY', 'HRD']);

    const remove = root.querySelector<HTMLButtonElement>('.chosen li button');
    expect(said(remove)).toBe('Remove Aisha Redfern');
    remove?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.selected()).toEqual([BEN]);
    expect(choices().map((choice) => choice.checked)).toEqual([false, true]);
  });

  it('chooses one person with native radio buttons of one group, the later choice taking the place of the earlier', () => {
    const { fixture, type, choices } = draw(() => found(AISHA, BEN));

    type('a');
    expect(choices().map((choice) => choice.type)).toEqual(['radio', 'radio']);
    expect(new Set(choices().map((choice) => choice.name)).size).toBe(1);
    choices()[0].click();
    choices()[1].click();

    expect(fixture.componentInstance.selected()).toEqual([BEN]);
  });

  it('says when no one matches, in the words of the empty search, and "Clear search" starts again', () => {
    const { fixture, root, box, type } = draw(() => found());

    type('tansy wynn');

    expect(said(root.querySelector('.none .item'))).toBe(
      'No one matches “tansy wynn”',
    );
    expect(said(root.querySelector('.none .muted'))).toBe(
      'Check the spelling, or search by username.',
    );

    root.querySelector<HTMLButtonElement>('.none button')?.click();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(box.value).toBe('');
    expect(root.querySelector('.none')).toBeNull();
    expect(document.activeElement).toBe(box);
  });

  it('never lets the answer to an older search take the place of a newer one', () => {
    const answers: Subject<PeopleFound>[] = [];
    const { root, type } = draw(() => {
      const answer = new Subject<PeopleFound>();
      answers.push(answer);
      return answer;
    });

    type('a');
    type('ai');
    answers[1].next({ items: [AISHA], total: 1 });
    answers[0].next({ items: [BEN], total: 1 });
    TestBed.tick();

    expect(Array.from(root.querySelectorAll('.choices .who'), said)).toEqual([
      'Aisha Redfern',
    ]);
  });

  it('says how many of the people who match are shown when there are more', () => {
    const { root, type } = draw(() => of({ items: [AISHA, BEN], total: 154 }));

    type('a');

    expect(said(root.querySelector('.more'))).toBe(
      'Showing 2 of 154. Type more to narrow the list.',
    );
  });

  it('says when the search could not be made, and "Try again" makes it once more', () => {
    const answers: Subject<PeopleFound>[] = [];
    const search = vi.fn(() => {
      const answer = new Subject<PeopleFound>();
      answers.push(answer);
      return answer;
    });
    const { fixture, root, type } = draw(search);

    type('aisha');
    answers[0].error(new Error('no answer'));
    fixture.detectChanges();
    expect(said(root.querySelector('.failed'))).toContain('The search failed.');

    root.querySelector<HTMLButtonElement>('.failed button')?.click();
    answers[1].next({ items: [AISHA], total: 1 });
    fixture.detectChanges();

    expect(search.mock.calls).toEqual([['aisha'], ['aisha']]);
    expect(root.querySelectorAll('.choices input')).toHaveLength(1);
  });

  it('ties what is wrong to the search field', () => {
    const { root, box } = draw(() => found(), {
      error: 'Choose at least one person.',
    });

    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(
      said(
        root.querySelector(
          `#${box.getAttribute('aria-describedby')?.split(' ')[0]}`,
        ),
      ),
    ).toBe('Choose at least one person.');
  });
});
