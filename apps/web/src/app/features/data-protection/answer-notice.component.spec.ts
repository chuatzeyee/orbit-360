import { TestBed } from '@angular/core/testing';
import type { CycleNotice } from '@orbit360/contract';
import { Subject, of } from 'rxjs';
import { AnswerNoticeComponent } from './answer-notice.component';
import { DataProtectionApi } from './data-protection.api';

// The unit runner's document does not open a dialog: these set and clear the open attribute as the platform does.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const NOTICE = {
  organisation: 'Larkfield Works',
  cycleName: 'Spring round',
  endDate: '2026-12-18',
  purpose: 'DEVELOPMENT',
  groups: [
    { raterGroupType: 'MANAGER', isAnonymous: false, minimum: null },
    { raterGroupType: 'PEER', isAnonymous: true, minimum: 3 },
  ],
  asReviewer: true,
  asReviewee: false,
  officer: { name: 'The officer', email: 'officer@larkfield.test', phone: null },
  retentionMonths: 24,
  seenAt: null,
} as unknown as CycleNotice;

function press(root: HTMLElement, words: string): void {
  const button = Array.from(root.querySelectorAll('dialog button')).find(
    (each) => each.textContent?.trim() === words,
  ) as HTMLButtonElement | undefined;
  if (!button) throw new Error(`no button says ${words}`);
  button.click();
}

function open(notice: CycleNotice) {
  const seen = new Subject<{ seenAt: string }>();
  const api = {
    notice: vi.fn(() => of(notice)),
    noticeSeen: vi.fn(() => seen),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: DataProtectionApi, useValue: api }],
  });
  const fixture = TestBed.createComponent(AnswerNoticeComponent);
  fixture.componentRef.setInput('cycleId', 'c-1');
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const shown = () => root.querySelector('[data-testid="answer-notice"]');
  return { api, seen, fixture, root, shown };
}

describe('AnswerNoticeComponent', () => {
  it('holds the page behind a dialog until Continue, and then records that it was seen', () => {
    const { api, seen, fixture, root, shown } = open(NOTICE);

    const sentences = Array.from(shown()?.querySelectorAll('p') ?? [], (p) =>
      p.textContent?.trim(),
    );
    expect(sentences).toHaveLength(4);
    expect(sentences[2]).toContain('24 months');
    expect(sentences[3]).toContain('officer@larkfield.test');
    const buttons = Array.from(root.querySelectorAll('dialog button'), (b) =>
      b.textContent?.trim(),
    );
    expect(buttons.sort()).toEqual(['Back', 'Continue']);

    press(root, 'Continue');
    expect(api.noticeSeen).toHaveBeenCalledExactlyOnceWith('c-1');
    fixture.detectChanges();
    expect(shown()).not.toBeNull();

    seen.next({ seenAt: '2026-12-11T01:00:00.000Z' });
    fixture.detectChanges();
    expect(shown()).toBeNull();
  });

  it('shows nothing where the notice was already seen', () => {
    const { api, shown } = open({
      ...NOTICE,
      seenAt: '2026-12-01T00:00:00.000Z',
    } as CycleNotice);

    expect(shown()).toBeNull();
    expect(api.noticeSeen).not.toHaveBeenCalled();
  });

  it('has a way back that records nothing and tells the page, which decides where it leads', () => {
    const { api, fixture, root, shown } = open(NOTICE);
    const left = vi.fn();
    fixture.componentInstance.left.subscribe(left);

    press(root, 'Back');
    fixture.detectChanges();

    expect(api.noticeSeen).not.toHaveBeenCalled();
    expect(left).toHaveBeenCalledTimes(1);
    expect(shown()).toBeNull();
  });

  it('is drawn for a cycle from before purposes were kept, without a sentence about one, so that it can be acknowledged', () => {
    const { api, root, shown } = open({ ...NOTICE, purpose: null } as CycleNotice);

    const sentences = Array.from(shown()?.querySelectorAll('p') ?? [], (p) =>
      p.textContent?.trim(),
    );
    expect(sentences).toHaveLength(3);
    expect(sentences.join(' ')).not.toMatch(/development|appraisal|null/i);
    press(root, 'Continue');
    expect(api.noticeSeen).toHaveBeenCalledExactlyOnceWith('c-1');
  });

  describe('a cycle with the AI coach', () => {
    const COACH = {
      providerName: 'Groq',
      providerPlaces: 'the United States and other countries where Groq operates',
      retentionLine: 'Groq does not keep them',
    };
    const words = (shown: () => Element | null) => shown()?.textContent ?? '';

    it('tells a reviewer, before the first answer is kept, that their answers may be sent, to whom and where', () => {
      const { shown } = open({ ...NOTICE, coach: COACH } as CycleNotice);
      expect(words(shown)).toContain('may talk their report through with an AI coach');
      expect(words(shown)).toContain('Your answers as a peer, without your name, would then be sent to Groq in the United States and other countries where Groq operates.');
      expect(words(shown)).toContain('Answers given as a manager are labelled as the manager’s.');
      expect(words(shown)).toContain('Names you type inside a comment are sent as typed');
    });

    it('says nothing of it to somebody who is only reviewed, or in a cycle without it', () => {
      const reviewed = open({ ...NOTICE, coach: COACH, asReviewer: false, asReviewee: true } as CycleNotice);
      expect(words(reviewed.shown)).not.toContain('AI coach');
      TestBed.resetTestingModule();
      expect(words(open({ ...NOTICE, coach: null } as CycleNotice).shown)).not.toContain('AI coach');
      TestBed.resetTestingModule();
      expect(words(open(NOTICE).shown)).not.toContain('AI coach');
    });
  });
});
