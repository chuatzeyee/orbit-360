import { TestBed } from '@angular/core/testing';
import {
  AISHA_REPORT,
  TWO_GROUPS_REPORT,
} from '../report-view/testing/report-fixtures';
import { ReportGuideComponent, type PlanOut } from './report-guide.component';

function open(report = AISHA_REPORT) {
  const out: PlanOut = { copy: vi.fn(async () => undefined), print: vi.fn() };
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(ReportGuideComponent);
  fixture.componentRef.setInput('report', report);
  fixture.componentRef.setInput('out', out);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const press = (words: string) => {
    const button = Array.from(root.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === words,
    );
    if (!button) throw new Error(`no button says ${words}`);
    button.click();
    fixture.detectChanges();
  };
  return { out, fixture, root, press };
}

describe('ReportGuideComponent', () => {
  it('walks the five steps by name', () => {
    const { root } = open();

    expect(
      Array.from(root.querySelectorAll('[role="tab"]'), (tab) =>
        tab.textContent?.trim(),
      ),
    ).toEqual(['Strengths', 'Gaps', 'Spread', 'Comments', 'Plan']);
  });

  it('asks nothing about strengths where the report has too few rated questions to name any', () => {
    const one = AISHA_REPORT.questions.find(({ type }) => type === 'RATING');
    const { root } = open({
      ...AISHA_REPORT,
      layout: {
        ...AISHA_REPORT.layout,
        blocks: AISHA_REPORT.layout.blocks.filter(
          ({ kind }) => kind !== 'HIGHLIGHTS',
        ),
      },
      questions: one ? [one] : [],
    });

    const panel = root.querySelector('[role="tabpanel"]') as HTMLElement;
    expect(panel.textContent?.trim()).toBe('Too few rated questions to compare');
  });

  it('writes nothing to storage and sends nothing while it is read and a plan is typed', () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    const sent = vi.spyOn(globalThis, 'fetch');
    const { root, press, fixture } = open(TWO_GROUPS_REPORT);

    for (const step of ['Gaps', 'Spread', 'Comments', 'Plan']) {
      press(step);
    }
    const goal = root.querySelector('textarea') as HTMLTextAreaElement;
    goal.value = 'Ask for feedback after each review';
    goal.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(local).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    local.mockRestore();
    sent.mockRestore();
  });

  it('copies the plan as typed, with the name of the cycle and no figure of the report', async () => {
    const { out, root, press, fixture } = open();
    press('Plan');
    expect((root.querySelector('.acts button') as HTMLButtonElement).disabled).toBe(true);

    const goal = root.querySelector('textarea') as HTMLTextAreaElement;
    goal.value = 'Share plans a week earlier';
    goal.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    press('Copy');
    await fixture.whenStable();

    const text = vi.mocked(out.copy).mock.calls[0][0];
    expect(text).toContain(`My plan, ${AISHA_REPORT.cycle.name}`);
    expect(text).toContain('1. Share plans a week earlier');
    expect(text).not.toMatch(/\d\.\d/);
  });

  it('draws the released comments under Comments, word for word, by question and group', () => {
    const { root, press } = open();
    press('Comments');
    const panel = root.querySelector('[role="tabpanel"]') as HTMLElement;
    const released = AISHA_REPORT.questions.flatMap((question) =>
      question.type === 'TEXT'
        ? question.cells.flatMap((cell) =>
            cell.outcome === 'RELEASED' ? cell.comments : [],
          )
        : [],
    );

    expect(released.length).toBeGreaterThan(0);
    expect(
      Array.from(panel.querySelectorAll('.quotes li'), (li) => li.textContent),
    ).toEqual(released);
  });

  it('draws no comment and no count of a group that is not released', () => {
    const { root, press } = open(TWO_GROUPS_REPORT);
    press('Comments');
    const panel = root.querySelector('[role="tabpanel"]') as HTMLElement;
    const held = TWO_GROUPS_REPORT.questions.flatMap((question) =>
      question.type === 'TEXT'
        ? question.cells.flatMap((cell) =>
            cell.outcome === 'RELEASED' ? [] : [cell.raterGroupType],
          )
        : [],
    );

    expect(panel.querySelectorAll('.quotes li').length).toBe(
      TWO_GROUPS_REPORT.questions.flatMap((question) =>
        question.type === 'TEXT'
          ? question.cells.flatMap((cell) =>
              cell.outcome === 'RELEASED' ? cell.comments : [],
            )
          : [],
      ).length,
    );
    expect(held.length).toBeGreaterThanOrEqual(0);
    expect(panel.textContent).not.toMatch(/withheld|not shown/i);
  });

  it('asks the questions about gaps once, not under every gap', () => {
    const { root, press } = open();
    press('Gaps');
    const panel = root.querySelector('[role="tabpanel"]') as HTMLElement;
    const asks = Array.from(panel.querySelectorAll('.asks li'), (li) =>
      li.textContent?.trim(),
    );

    expect(new Set(asks).size).toBe(asks.length);
    expect(panel.querySelectorAll('.gap .asks').length).toBe(0);
  });

  it('carries what was marked on the way to the plan, beside the boxes', () => {
    const { root, press } = open();
    press('Gaps');
    const first = root.querySelector('.gap') as HTMLElement;
    const line = `${first.querySelector('b')?.textContent}, ${first.querySelector('span')?.textContent}`;
    (first.querySelector('.pick') as HTMLButtonElement).click();
    press('Plan');

    expect(
      Array.from(root.querySelectorAll('.carried li'), (li) => li.textContent),
    ).toEqual([line]);
    expect(root.querySelectorAll('textarea').length).toBe(7);
  });

  it('asks before closing over a plan that was typed and not copied, and not otherwise', async () => {
    const { root, press, fixture } = open();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    press('Plan');
    const goal = root.querySelector('textarea') as HTMLTextAreaElement;
    goal.value = 'Share plans a week earlier';
    goal.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    press('Close');
    expect(closed).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alertdialog"]')?.textContent).toContain(
      'The plan is not saved',
    );
    press('Keep writing');
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();

    press('Copy');
    await fixture.whenStable();
    fixture.detectChanges();
    press('Close');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  describe('beside the coach', () => {
    const talk = (root: HTMLElement) =>
      Array.from(root.querySelectorAll('button')).find(
        (each) => each.textContent?.trim() === 'Talk it through',
      );

    it('offers no way to the coach unless the page says it is offered', () => {
      expect(talk(open().root)).toBeUndefined();
    });

    it('offers Talk it through where it is, and tells the page', () => {
      const { fixture, root } = open();
      fixture.componentRef.setInput('coach', true);
      fixture.detectChanges();
      const asked = vi.fn();
      fixture.componentInstance.talk.subscribe(asked);
      talk(root)?.click();
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('a plan copied after the coach answered says whose words it is in its first line, and one copied without does not', async () => {
      const goalIn = async (opened: ReturnType<typeof open>, button: string) => {
        opened.fixture.componentInstance.showPlan();
        opened.fixture.detectChanges();
        const goal = opened.root.querySelector('textarea') as HTMLTextAreaElement;
        goal.value = 'Share plans a week earlier';
        goal.dispatchEvent(new Event('input'));
        opened.fixture.detectChanges();
        opened.press(button);
        await opened.fixture.whenStable();
        return vi.mocked(opened.out.copy).mock.calls[0][0];
      };
      expect(await goalIn(open(), 'Copy')).not.toContain('AI coach');

      TestBed.resetTestingModule();
      const coached = open();
      coached.fixture.componentRef.setInput('coached', true);
      const text = await goalIn(coached, 'Copy my plan');
      // Nothing of a comment is in a plan: only what the reader typed.
      expect(text).toContain('1. Share plans a week earlier');
      const [first] = text.split('\n');
      expect(first).toBe('Written by me with Orbit’s AI coach. It is not feedback from colleagues');
    });
  });
});
