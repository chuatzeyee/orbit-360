import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionService } from '../auth/session.service';
import { HERE } from '../tenant/here';
import { ONBOARDING_KEY } from './onboarding-memory';
import { OnboardingService } from './onboarding.service';

function service(): OnboardingService {
  TestBed.configureTestingModule({
    providers: [
      { provide: SessionService, useValue: { person: signal({ id: 'u1' }) } },
      { provide: HERE, useValue: { place: { slug: 'north' } } },
    ],
  });
  return TestBed.inject(OnboardingService);
}

describe('OnboardingService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('keeps a change in the browser, for the person in this organisation', () => {
    const onboarding = service();

    onboarding.keep({ welcomed: true });

    expect(onboarding.memory().welcomed).toBe(true);
    expect(JSON.parse(localStorage.getItem(ONBOARDING_KEY) ?? '{}')).toEqual({
      people: { 'north/u1': expect.objectContaining({ welcomed: true }) },
    });
  });

  it('remembers for as long as the page lives where the browser refuses to keep anything', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    const onboarding = service();

    onboarding.keep({ welcomed: true });
    onboarding.keep({ tours: ['cycle'] });

    // Nothing was stored, and still the welcome is not shown a second time.
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull();
    expect(onboarding.memory().welcomed).toBe(true);
    expect(onboarding.memory().tours).toEqual(['cycle']);
  });
});
