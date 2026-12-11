import { NOTHING_KEPT } from '../../../core/onboarding/onboarding-memory';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import { of } from 'rxjs';
import { ADMIN_ROUTES } from '../admin.routes';
import {
  CYCLE,
  aCompletion,
  aCycle,
  aPage,
  aReadiness,
  said,
  visit,
} from './cycle.testing';
import { CyclesApi } from './cycles.api';
import { SurveyVersionsApi } from '../surveys/survey-versions.api';

async function open(url: string) {
  const api = {
    list: vi.fn(() => of(aPage([]))),
    read: vi.fn(() => of(aCycle())),
    readiness: vi.fn(() => of(aReadiness())),
    completion: vi.fn(() => of(aCompletion())),
    ratees: vi.fn(() => of(aPage([]))),
    assignments: vi.fn(() => of(aPage([]))),
  };
  const view = await visit(url, [{ path: 'admin', children: ADMIN_ROUTES }], [
    { provide: CyclesApi, useValue: api },
    // The walkthrough keeps quiet here: nothing is shown unasked.
    {
      provide: OnboardingService,
      useValue: { quiet: () => true, memory: () => NOTHING_KEPT, keep: () => undefined },
    },
    { provide: SurveyVersionsApi, useValue: { onOffer: () => of([]) } },
  ]);
  return { ...view, api };
}

describe('the addresses of the cycle screens', () => {
  it('/admin/cycles, opened directly, shows the list through the one entry of the admin routes', async () => {
    const { page, api } = await open('/admin/cycles');

    expect(said(page.querySelector('h1'))).toBe('Cycles');
    expect(api.list).toHaveBeenCalled();
  });

  it('/admin/cycles/new is the form, never a cycle named "new"', async () => {
    const { page, api } = await open('/admin/cycles/new');

    expect(said(page.querySelector('h1'))).toBe('Create cycle');
    expect(api.read).not.toHaveBeenCalled();
  });

  it.each([
    ['', '2026 year-end review', 'readiness'],
    ['/reviewees', 'Reviewees', 'ratees'],
    ['/assignments', 'Assignments', 'assignments'],
  ] as const)('a cycle\'s page at "%s" opens directly on that page, for that cycle', async (path, heading, read) => {
    const { page, api } = await open(`/admin/cycles/${CYCLE}${path}`);

    expect(said(page.querySelector('h1'))).toBe(heading);
    expect(api.read).toHaveBeenCalledWith(CYCLE);
    expect(api[read]).toHaveBeenCalled();
  });

  it('the first build\'s addresses under a cycle no longer lead to a form', async () => {
    const { page } = await open(`/admin/cycles/${CYCLE}/reviewees`);

    expect(page.querySelector('form')).toBeNull();
  });
});
