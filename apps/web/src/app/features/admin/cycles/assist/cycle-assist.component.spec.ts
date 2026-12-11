import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CycleReadiness, DateOnly } from '@orbit360/contract';
import { of } from 'rxjs';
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
) {
  const copier = vi.fn(async (_text: string) => undefined);
  const api = {
    ratees: vi.fn(() => of({ items: [], total: 0 })),
    assignments: vi.fn(() => of({ items: [], total: 0 })),
  };
  const dataProtection = {
    read: vi.fn(() => of(HELD)),
    setPurpose: vi.fn(() => of({ ...cycle, purpose: 'APPRAISAL' })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CyclesApi, useValue: api },
      { provide: DataProtectionApi, useValue: dataProtection },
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
  return { api, dataProtection, copier, fixture, root, press };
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
});
