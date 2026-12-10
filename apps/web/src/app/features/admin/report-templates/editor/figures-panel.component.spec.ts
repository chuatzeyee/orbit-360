import type { ReportTemplateDefinition } from '@orbit360/contract';
import { render, settle } from '../../dashboard/render.testing';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import { FiguresPanelComponent } from './figures-panel.component';

const RAISED: ReportTemplateDefinition = {
  ...STANDARD_DEFINITION,
  minimums: { ...STANDARD_DEFINITION.minimums, figures: 4 },
};

function open(definition: ReportTemplateDefinition) {
  const fixture = render(FiguresPanelComponent, { definition, problems: [] });
  const root = fixture.nativeElement as HTMLElement;
  const changes: ReportTemplateDefinition[] = [];
  fixture.componentInstance.changed.subscribe((d) => {
    changes.push(d);
    fixture.componentRef.setInput('definition', d);
  });
  const box = () => {
    const found = root.querySelector<HTMLInputElement>('[name="minimumFigures"]');
    if (!found) throw new Error('no minimum box');
    return found;
  };
  /** Each keystroke as the browser gives it: the first replaces the chosen text, the next are added to what the box then holds. */
  const type = async (text: string) => {
    for (const [index, key] of [...text].entries()) {
      box().value = index === 0 ? key : box().value + key;
      box().dispatchEvent(new Event('input'));
      await settle(fixture);
    }
  };
  const leave = async () => {
    box().dispatchEvent(new Event('change'));
    await settle(fixture);
  };
  return { changes, box, type, leave };
}

describe('FiguresPanelComponent, the stricter minimum for averages', () => {
  it('a value from 10 to 19 can be typed: "12" stays 12 while it is typed, and is kept', async () => {
    const { changes, box, type } = open(RAISED);

    await type('12');

    expect(box().value).toBe('12');
    expect(changes.at(-1)?.minimums.figures).toBe(12);
  });

  it('a value out of range is left as typed until the box is left, then brought into 3 to 20', async () => {
    const { changes, box, type, leave } = open(RAISED);

    await type('1');
    expect(box().value).toBe('1');
    expect(changes).toEqual([]);

    await leave();
    expect(box().value).toBe('3');
    expect(changes.at(-1)?.minimums.figures).toBe(3);
  });
});
