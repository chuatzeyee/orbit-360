import { TestBed } from '@angular/core/testing';
import type { CycleNotice } from '@orbit360/contract';
import { of, throwError } from 'rxjs';
import { DataProtectionApi } from './data-protection.api';
import { PendingNoticesComponent } from './pending-notices.component';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const notice = (cycleName: string) =>
  ({
    organisation: 'Larkfield Works',
    cycleName,
    endDate: '2026-12-18',
    purpose: 'DEVELOPMENT',
    groups: [{ raterGroupType: 'PEER', isAnonymous: true, minimum: 3 }],
    asReviewer: false,
    asReviewee: true,
    officer: { name: 'The officer', email: 'officer@larkfield.test', phone: null },
    retentionMonths: 24,
    seenAt: null,
  }) as unknown as CycleNotice;

function open(items: { cycleId: string; cycleName: string; asReviewee: boolean }[] | Error) {
  const api = {
    pendingNotices: vi.fn(() =>
      items instanceof Error ? throwError(() => items) : of({ items }),
    ),
    notice: vi.fn((id: string) => of(notice(id))),
    noticeSeen: vi.fn(() => of({ seenAt: '2026-12-11T01:00:00.000Z' })),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: DataProtectionApi, useValue: api }],
  });
  const fixture = TestBed.createComponent(PendingNoticesComponent);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const press = (words: string) => {
    const button = Array.from(root.querySelectorAll('dialog button')).find(
      (each) => each.textContent?.trim() === words,
    ) as HTMLButtonElement | undefined;
    if (!button) throw new Error(`no button says ${words}`);
    button.click();
    fixture.detectChanges();
  };
  const shown = () => root.querySelectorAll('[data-testid="answer-notice"]').length;
  return { api, root, press, shown, fixture };
}

describe('PendingNoticesComponent', () => {
  it('puts to a reviewee the notice of each cycle about them, one at a time, when Orbit is opened', () => {
    const { api, press, shown } = open([
      { cycleId: 'c-1', cycleName: 'Spring', asReviewee: true },
      { cycleId: 'c-2', cycleName: 'Autumn', asReviewee: true },
    ]);

    expect(shown()).toBe(1);
    expect(api.notice).toHaveBeenCalledExactlyOnceWith('c-1');
    press('Continue');
    expect(api.noticeSeen).toHaveBeenCalledExactlyOnceWith('c-1');
    expect(api.notice).toHaveBeenLastCalledWith('c-2');
    expect(shown()).toBe(1);
    press('Continue');
    expect(shown()).toBe(0);
  });

  it('leaves a reviewer who is no reviewee to the notice on the form', () => {
    const { api, shown } = open([
      { cycleId: 'c-1', cycleName: 'Spring', asReviewee: false },
    ]);

    expect(shown()).toBe(0);
    expect(api.notice).not.toHaveBeenCalled();
  });

  it('Later records nothing and puts the rest off until Orbit is opened again', () => {
    const { api, press, shown } = open([
      { cycleId: 'c-1', cycleName: 'Spring', asReviewee: true },
      { cycleId: 'c-2', cycleName: 'Autumn', asReviewee: true },
    ]);

    press('Later');

    expect(api.noticeSeen).not.toHaveBeenCalled();
    expect(shown()).toBe(0);
  });

  it('shows nothing where the list cannot be read', () => {
    expect(open(new Error('offline')).shown()).toBe(0);
  });
});
