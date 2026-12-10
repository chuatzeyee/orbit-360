import {
  COMMENT_ANSWERS_SAYING_NOTHING,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { render, said, settle } from '../../dashboard/render.testing';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import { SayingNothingComponent } from './saying-nothing.component';

/**
 * The administrator's choice for comments that say nothing: keep them, the default, or leave them out, with the
 * product's list of such answers shown beside the choice.
 */

function open(definition: ReportTemplateDefinition) {
  const fixture = render(SayingNothingComponent, { definition });
  const root = fixture.nativeElement as HTMLElement;
  const changes: ReportTemplateDefinition[] = [];
  fixture.componentInstance.changed.subscribe((d) => {
    changes.push(d);
    fixture.componentRef.setInput('definition', d);
  });
  const radio = (value: string) => {
    const found = root.querySelector<HTMLInputElement>(
      `input[name="commentsSayingNothing"][value="${value}"]`,
    );
    if (!found) throw new Error(`no choice ${value}`);
    return found;
  };
  return { fixture, root, changes, radio };
}

describe('SayingNothingComponent', () => {
  it('offers two choices, keeping chosen for a definition without the setting', () => {
    const { root, radio } = open(STANDARD_DEFINITION);

    expect(radio('KEEP').checked).toBe(true);
    expect(radio('LEAVE_OUT').checked).toBe(false);
    expect(said(root)).toContain('Comments that say nothing');
  });

  it('shows every answer of the product’s list beside the choice', () => {
    const { root } = open(STANDARD_DEFINITION);
    const listed = Array.from(root.querySelectorAll('.said-nothing li')).map(
      (li) => li.textContent?.trim(),
    );

    expect(listed).toEqual([...COMMENT_ANSWERS_SAYING_NOTHING]);
  });

  it('emits the definition with LEAVE_OUT when leaving out is chosen, and KEEP when keeping is chosen again', async () => {
    const { fixture, changes, radio } = open(STANDARD_DEFINITION);

    radio('LEAVE_OUT').click();
    await settle(fixture);
    radio('KEEP').click();
    await settle(fixture);

    expect(changes.map((d) => d.commentsSayingNothing)).toEqual([
      'LEAVE_OUT',
      'KEEP',
    ]);
    expect(changes[0]).toEqual({
      ...STANDARD_DEFINITION,
      commentsSayingNothing: 'LEAVE_OUT',
    });
    expect('commentsSayingNothing' in STANDARD_DEFINITION).toBe(false);
  });

  it('shows leaving out as chosen for a template that leaves them out', () => {
    const { radio } = open({
      ...STANDARD_DEFINITION,
      commentsSayingNothing: 'LEAVE_OUT',
    });

    expect(radio('LEAVE_OUT').checked).toBe(true);
  });

  it('says what each choice does in plain words, labels without full stops', () => {
    const { root } = open(STANDARD_DEFINITION);
    const labels = Array.from(root.querySelectorAll('label.check')).map(
      (label) => label.textContent?.trim() ?? '',
    );

    expect(labels).toEqual([
      'Keep them: shown and counted as written',
      'Leave them out: not shown, counted or exported',
    ]);
    labels.forEach((label) => expect(label).not.toMatch(/[.–—]$/));
  });

  it('ties the explanation and the list to the choice, and an error too when there is one', async () => {
    const { fixture, root } = open(STANDARD_DEFINITION);
    const fieldset = root.querySelector('fieldset');
    const described = () =>
      (fieldset?.getAttribute('aria-describedby') ?? '').split(' ');

    const [hint, list] = described();
    expect(root.querySelector(`#${hint}`)?.classList).toContain('field-hint');
    expect(root.querySelector(`#${list}`)?.classList).toContain('said-nothing');
    expect(fieldset?.getAttribute('aria-invalid')).toBeNull();

    fixture.componentRef.setInput('problems', [
      { path: 'commentsSayingNothing', message: 'Choose keep or leave out' },
    ]);
    await settle(fixture);
    const error = described()[2];
    expect(said(root.querySelector(`#${error}`))).toBe('Choose keep or leave out');
    expect(fieldset?.getAttribute('aria-invalid')).toBe('true');
  });
});
