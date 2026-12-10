import type { RaterGroupType } from '@orbit360/contract';
import { allSaid, render, said } from '../cycle.testing';
import { RaterGroupsFieldComponent } from './rater-groups-field.component';

const ALL: readonly RaterGroupType[] = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'];

function draw(inputs: Record<string, unknown> = {}) {
  const fixture = render(RaterGroupsFieldComponent, {
    groups: ALL,
    minimum: '3',
    ...inputs,
  });
  const root = fixture.nativeElement as HTMLElement;
  const boxes = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  return { fixture, root, boxes };
}

describe('RaterGroupsFieldComponent', () => {
  it('describes self and manager as shown with the reviewer\'s name, and peers and direct reports as anonymous', () => {
    const { root, boxes } = draw();

    expect(allSaid(root, '.group')).toEqual([
      "Self Shown with the reviewer's name",
      "Manager Shown with the reviewer's name",
      'Peers Anonymous, shown only as a group',
      'Direct reports Anonymous, shown only as a group',
    ]);
    // Each line is tied to its checkbox for assistive technology.
    for (const box of boxes()) {
      const line = root.querySelector(`#${box.getAttribute('aria-describedby')}`);
      expect(said(line)).toMatch(/^(Shown with|Anonymous)/);
    }
  });

  it('offers one minimum, preset to 3, and no setting that makes a group anonymous or identified', () => {
    const { root } = draw();

    const minimum = root.querySelectorAll<HTMLInputElement>('input[type="number"]');
    expect(minimum).toHaveLength(1);
    expect(minimum[0].value).toBe('3');
    expect(said(root.querySelector('app-field label'))).toBe(
      'Minimum',
    );
    expect(root.querySelectorAll('input')).toHaveLength(5);
  });

  it('offers no minimum while only self and manager are ticked', () => {
    const { root } = draw({ groups: ['SELF', 'MANAGER'] });

    expect(root.querySelector('input[type="number"]')).toBeNull();
  });

  it('gives the groups ticked and the minimum typed back to the form', () => {
    const { fixture, boxes, root } = draw({ groups: ['SELF'] });

    boxes()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.groups()).toEqual(['SELF', 'PEER']);

    const minimum = root.querySelector<HTMLInputElement>('input[type="number"]');
    minimum!.value = '5';
    minimum!.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.minimum()).toBe('5');

    boxes()[0].click();
    expect(fixture.componentInstance.groups()).toEqual(['PEER']);
  });

  it('ties a refusal to the group of checkboxes and to the minimum', () => {
    const { root, boxes } = draw({
      groupsError: 'Choose at least one rater group.',
      minimumError: 'Enter a whole number from 3 to 10.',
    });

    const group = root.querySelector('fieldset');
    expect(said(root.querySelector(`#${group?.getAttribute('aria-describedby')}`))).toBe(
      'Choose at least one rater group.',
    );
    expect(boxes().every((box) => box.getAttribute('aria-invalid') === 'true')).toBe(true);
    const minimum = root.querySelector('input[type="number"]');
    expect(minimum?.getAttribute('aria-invalid')).toBe('true');
    expect(
      said(root.querySelector(`#${minimum?.getAttribute('aria-describedby')?.split(' ')[0]}`)),
    ).toBe('Enter a whole number from 3 to 10.');
  });
});
