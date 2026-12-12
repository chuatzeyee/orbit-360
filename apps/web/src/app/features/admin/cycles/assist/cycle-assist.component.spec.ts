import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CycleReadiness, DateOnly } from '@orbit360/contract';
import { of, throwError } from 'rxjs';
import { CoachAdminApi } from '../../../../core/coach/coach-admin.api';
import { DataProtectionApi } from '../../../data-protection/data-protection.api';
import { aCycle } from '../cycle.fixtures';
import { CyclesApi } from '../cycles.api';
import { CycleAssistComponent } from './cycle-assist.component';

const HELD = {
  officer: { name: 'The officer', email: 'officer@larkfield.test', phone: null },
  retentionMonths: 24,
};

function open(
  cycle = aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT' }),
  readiness: Partial<CycleReadiness['blockers']> | null = null,
  coachOn = false,
) {
  const coach = {
    settings: vi.fn(() =>
      coachOn
        ? of({ available: true, allowed: true, on: true, supportContact: 'People team', editCounter: 1 })
        : throwError(() => new Error('refused')),
    ),
    setCycleCoach: vi.fn((_id: string, on: boolean) => of({ ...cycle, coach: on })),
  };
  const copier = vi.fn(async (_text: string) => undefined);
  const api = {
    ratees: vi.fn(() => of({ items: [], total: 0 })),
    assignments: vi.fn(() => of({ items: [], total: 0 })),
  };
  const dataProtection = {
    read: vi.fn(() => of(HELD)),
    notice: vi.fn(() =>
      of({
        coach: {
          providerName: 'Groq',
          providerPlaces: 'the United States and other countries where Groq operates',
          retentionLine: 'Groq does not keep them',
        },
      }),
    ),
    setPurpose: vi.fn(() => of({ ...cycle, purpose: 'APPRAISAL' })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CyclesApi, useValue: api },
      { provide: DataProtectionApi, useValue: dataProtection },
      { provide: CoachAdminApi, useValue: coach },
    ],
  });
  const fixture = TestBed.createComponent(CycleAssistComponent);
  fixture.componentRef.setInput('cycle', cycle);
  fixture.componentRef.setInput(
    'readiness',
    readiness && ({ blockers: readiness } as CycleReadiness),
  );
  fixture.componentRef.setInput('copier', copier);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const press = async (words: string, within: ParentNode = root) => {
    const button = Array.from(within.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === words,
    );
    if (!button) throw new Error(`no button says ${words}`);
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { api, dataProtection, coach, copier, fixture, root, press };
}

describe('CycleAssistComponent', () => {
  it('names what the server still needs before a draft can start', () => {
    const { root } = open(aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT' }), {
      missing: ['OFFICER', 'AGREEMENT'],
    });

    expect(
      Array.from(root.querySelectorAll('.pill'), (pill) => pill.textContent?.trim()),
    ).toEqual(['Officer', 'Agreement']);
  });

  it('asks a draft without a purpose for one, and says that it is fixed once the cycle starts', () => {
    const { root, dataProtection, fixture } = open(aCycle({ status: 'DRAFT' }));
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);

    expect(root.textContent).toContain('Fixed once the cycle starts');
    const select = root.querySelector('select[name="purpose"]') as HTMLSelectElement;
    select.value = 'APPRAISAL';
    select.dispatchEvent(new Event('change'));

    expect(dataProtection.setPurpose).toHaveBeenCalledWith(expect.any(String), 'APPRAISAL');
  });

  it('offers five messages to copy, written from the cycle and the officer, and sends none', async () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    const { root, press, copier } = open();

    await press('Messages');
    const rows = Array.from(root.querySelectorAll('[data-testid="messages"] li'));
    expect(rows).toHaveLength(5);
    await press('Copy', rows[0]);

    const text = copier.mock.calls[0][0];
    expect(text).toContain('officer@larkfield.test');
    expect(text).not.toMatch(/[–—·]/);
    expect(sent).not.toHaveBeenCalled();
    sent.mockRestore();
  });

  it('runs the setup check over the cycle’s own lists and says so when nothing is found', async () => {
    const { root, press, api } = open(
      aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT', rateeCount: 2 }),
    );

    await press('Check');

    expect(api.ratees).toHaveBeenCalled();
    expect(api.assignments).toHaveBeenCalled();
    expect(root.querySelector('[data-testid="setup-findings"]')).not.toBeNull();
  });

  it('offers no check of a cycle that has no reviewees: there is nothing to find', () => {
    const { root } = open(aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT', rateeCount: 0 }));
    const check = Array.from(root.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === 'Check',
    ) as HTMLButtonElement;

    expect(check.disabled).toBe(true);
  });

  it('does not say again what Readiness says: a group that cannot reach its minimum', async () => {
    const cycle = aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT', rateeCount: 1 });
    const { root, press, api } = open(cycle);
    const person = (id: string, displayName: string) => ({ id, displayName });
    api.ratees.mockReturnValue(
      of({ items: [{ ratee: person('r', 'Aisha Redfern'), manager: null }], total: 1 }) as never,
    );
    api.assignments.mockReturnValue(
      of({
        items: [
          { rater: person('p1', 'Ben Thorne'), ratee: person('r', 'Aisha Redfern'), raterGroupType: 'PEER' },
        ],
        total: 1,
      }) as never,
    );

    await press('Check');

    const said = root.querySelector('[data-testid="setup-findings"]')?.textContent ?? '';
    expect(said).not.toMatch(/minimum/);
    expect(said).not.toContain('Nothing found');
  });

  it('says when a closed cycle is deleted', () => {
    const { root } = open(
      aCycle({ status: 'CLOSED', purpose: 'DEVELOPMENT', deleteOn: '2028-10-26' as DateOnly }),
    );

    expect(root.querySelector('[data-testid="delete-on"]')?.textContent).toMatch(
      /26.Oct.2028/,
    );
    expect(root.textContent).not.toContain('Check');
  });

  describe('the AI coach', () => {
    const box = (root: HTMLElement) => root.querySelector<HTMLInputElement>('input[name="coach"]');

    it('has no box for somebody who may not read the organisation’s switch, or where it is off', async () => {
      const { fixture, root } = open();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(box(root)).toBeNull();
      expect(root.querySelector('[data-testid="coach"]')).toBeNull();
    });

    it('sets a draft’s switch and tells the page what the cycle is now', async () => {
      const { fixture, root, coach } = open(aCycle({ status: 'DRAFT', purpose: 'DEVELOPMENT' }), null, true);
      await fixture.whenStable();
      fixture.detectChanges();
      const changed = vi.fn();
      fixture.componentInstance.changed.subscribe(changed);
      const input = box(root);
      expect(input?.checked).toBe(false);
      if (!input) throw new Error('no box');
      input.checked = true;
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(coach.setCycleCoach).toHaveBeenCalledExactlyOnceWith(expect.any(String), true);
      expect(changed).toHaveBeenCalledWith(expect.objectContaining({ coach: true }));
    });

    it('once the cycle has started shows a chip in place of the box: the switch is fixed', async () => {
      const { fixture, root } = open(aCycle({ status: 'ACTIVE', purpose: 'DEVELOPMENT', coach: true }), null, true);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(box(root)).toBeNull();
      expect(root.querySelector('[data-testid="coach"]')?.textContent?.trim()).toBe('AI coach');
    });

    it('the message to reviewers of a cycle with the coach says who their answers may be sent to, as the notice does', async () => {
      const { root, press, copier } = open(aCycle({ status: 'ACTIVE', purpose: 'DEVELOPMENT', coach: true }));
      await press('Messages');
      for (const row of Array.from(root.querySelectorAll('[data-testid="messages"] li'))) {
        await press('Copy', row);
      }
      const texts = copier.mock.calls.map(([text]) => text);
      expect(texts.filter((text) => text.includes('would then be sent to Groq in the United States'))).toHaveLength(1);
    });
  });
});
