import { Component, computed, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  CreateExportJobRequest,
  ExportJobDetail,
  ExportJobId,
  PersonRef,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import {
  SessionEndedDialogComponent,
  SessionService,
} from '../../../core/auth';
import { ExportControlComponent } from './export-control.component';
import { ExportJobsService } from './export-jobs.service';
import { CYCLE, JOB_ID, RATEE, aJob, completed } from './export.testing';
import * as entry from './index';

// The unit runner's document does not open a dialog. These stand-ins set and clear the
// open attribute as the platform does, and say that a dialog has closed a moment after
// it was told to, as the platform does: the order of two dialogs depends on it.
function standInForTheDialogElement(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    setTimeout(() => this.dispatchEvent(new Event('close')));
  };
}

// Whatever the provider draws in the signed-out dialog.
@Component({
  selector: 'app-stand-in-sign-in',
  template: '<input name="username" />',
})
class StandInSignIn {
  readonly inDialog = input(false);
  readonly busy = signal(false);
  submit(): void {
    // The test signs the person in again through the session stand-in.
  }
}

// A page as the application has it: the page first, the signed-out dialog after
// it, mounted once over everything.
@Component({
  imports: [ExportControlComponent, SessionEndedDialogComponent],
  template: `
    <main>
      <h1>Tansy Wynn Lowe</h1>
      <app-export-control id="first" [cycle]="cycle" [ratee]="ratee()" />
      <app-export-control id="second" [cycle]="cycle" [ratee]="null" />
    </main>
    <app-session-ended-dialog />
  `,
})
class PageComponent {
  readonly cycle = CYCLE;
  readonly ratee = signal<PersonRef | null>(RATEE);
}

// One reviewee's report as its page mounts the control: a PDF, and nothing else.
@Component({
  imports: [ExportControlComponent, SessionEndedDialogComponent],
  template: `
    <main>
      <h1>Tansy Wynn Lowe</h1>
      <app-export-control
        id="first"
        [primary]="true"
        [cycle]="cycle"
        [ratee]="ratee()"
        [formats]="pdfOnly"
      />
    </main>
    <app-session-ended-dialog />
  `,
})
class PdfOnlyComponent {
  readonly cycle = CYCLE;
  readonly ratee = signal<PersonRef | null>(RATEE);
  readonly pdfOnly = ['PDF'] as const;
}

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

function render(
  page: typeof PageComponent | typeof PdfOnlyComponent = PageComponent,
) {
  standInForTheDialogElement();
  const requests: {
    body: CreateExportJobRequest;
    answer: Subject<ExportJobDetail>;
  }[] = [];
  const readings: { id: ExportJobId; answer: Subject<ExportJobDetail> }[] = [];
  const jobs: Pick<ExportJobsService, 'request' | 'read' | 'download'> = {
    request: (body) => {
      const answer = new Subject<ExportJobDetail>();
      requests.push({ body, answer });
      return answer;
    },
    read: (id) => {
      const answer = new Subject<ExportJobDetail>();
      readings.push({ id, answer });
      return answer;
    },
    download: () => new Subject<void>(),
  };
  const ended = signal(false);
  const session = {
    ended,
    restored: new Subject<void>(),
    replacingPassword: computed(() => false),
    lastSavedAt: signal<Date | null>(null),
    provider: signal({ signInForm: StandInSignIn }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ExportJobsService, useValue: jobs },
      { provide: SessionService, useValue: session },
    ],
  });
  const fixture = TestBed.createComponent<PageComponent | PdfOnlyComponent>(
    page,
  );
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  fixture.detectChanges();

  /** Lets what was put off for a moment happen, and the page be drawn again. */
  const settle = () => {
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();
  };
  const control = (id: 'first' | 'second') => {
    const host = root.querySelector(`#${id}`) as HTMLElement;
    const button = host.querySelector('button') as HTMLButtonElement;
    const dialog = () => host.querySelector('dialog');
    const press = (selector: string) => {
      (dialog()?.querySelector(selector) as HTMLElement).click();
      settle();
    };
    return {
      host,
      button,
      dialog,
      isOpen: () => dialog()?.hasAttribute('open') ?? false,
      status: () => text(dialog()?.querySelector('[role="status"]')),
      openIt() {
        button.focus();
        button.click();
        settle();
      },
      startExport: () => press('.modal-actions .btn:not(.quiet)'),
      closeIt: () => press('.modal-actions .btn.quiet'),
    };
  };
  return {
    fixture,
    root,
    session,
    requests,
    readings,
    settle,
    control,
    signedOutDialog: () =>
      root.querySelector(
        'app-session-ended-dialog dialog',
      ) as HTMLDialogElement,
    /** Answers the latest request for an export with a job. */
    accepted(job: ExportJobDetail) {
      requests[requests.length - 1].answer.next(job);
      settle();
    },
    /** Lets the time to the next reading pass and answers the latest reading. */
    read(job: ExportJobDetail) {
      vi.advanceTimersByTime(3_000);
      readings[readings.length - 1].answer.next(job);
      settle();
    },
  };
}

describe('ExportControlComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-11-26T06:30:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('is the one thing other features take from this folder', () => {
    expect(Object.keys(entry)).toEqual(['ExportControlComponent']);
    expect(entry.ExportControlComponent).toBe(ExportControlComponent);
  });

  it('is a button, Export as CSV or XLSX, with the download icon, that opens the dialog', () => {
    const { control } = render();
    const { button, host, isOpen, openIt, dialog } = control('first');

    expect(text(button)).toBe('Export as CSV or XLSX');
    expect(button.type).toBe('button');
    expect(button.querySelector('use')?.getAttribute('href')).toBe('#i-download');
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(host.querySelectorAll('.split-main')).toHaveLength(1);
    expect(isOpen()).toBe(false);

    openIt();

    expect(isOpen()).toBe(true);
    expect(text(dialog()?.querySelector('h2'))).toBe('Export report');
  });

  it('Luminous 9.14 is a split button: the chevron opens a menu of the two formats, and each opens the dialog with that format chosen', () => {
    const { control, settle } = render();
    const { host, isOpen, dialog } = control('first');
    const more = host.querySelector('.split-more') as HTMLButtonElement;

    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(more.getAttribute('aria-label')).toBe(
      'Choose a file format',
    );

    more.click();
    settle();

    expect(more.getAttribute('aria-expanded')).toBe('true');
    const items = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    expect(items.map((item) => text(item))).toEqual([
      'CSV file',
      'XLSX workbook',
    ]);

    items[0].click();
    settle();

    expect(host.querySelector('[role="menu"]')).toBeNull();
    expect(isOpen()).toBe(true);
    expect(
      (dialog()?.querySelector('input[type="radio"]:checked') as HTMLInputElement)
        .value,
    ).toBe('CSV');
  });

  it('Luminous 9.14 closes the format menu on Escape and gives focus back to the chevron', () => {
    const { control, settle } = render();
    const { host } = control('first');
    const more = host.querySelector('.split-more') as HTMLButtonElement;
    more.click();
    settle();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    settle();

    expect(host.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it('exports what its two inputs say and offers nothing by which that could differ', () => {
    const { control, requests } = render();
    const first = control('first');
    first.openIt();

    first.startExport();

    expect(text(first.dialog()?.querySelector('p'))).toBe(
      'The report for Tansy Wynn Lowe in Mid-year 360 review 2026',
    );
    expect(requests.map(({ body }) => body)).toEqual([
      { cycleId: CYCLE.id, rateeId: RATEE.id, format: 'XLSX' },
    ]);
    expect(
      first.host.querySelectorAll('select, a, input:not([type="radio"])'),
    ).toHaveLength(0);
  });

  it('goes on following the job while its dialog is closed, and shows it where it stands when opened again', () => {
    const { control, requests, accepted, read } = render();
    const first = control('first');
    first.openIt();
    first.startExport();
    accepted(aJob());
    first.closeIt();
    expect(first.isOpen()).toBe(false);

    read(aJob({ status: 'PROCESSING' }));
    read(completed());
    first.openIt();

    expect(first.status()).toMatch(/^Completed Available until/);
    expect(
      text(first.dialog()?.querySelector('.modal-actions .btn:not(.quiet)')),
    ).toBe('Download XLSX');
    expect(requests).toHaveLength(1);
  });

  it('lets two controls on one page follow their own jobs', () => {
    const { control, requests, readings, accepted } = render();
    const first = control('first');
    const second = control('second');
    first.openIt();
    first.startExport();
    accepted(aJob());
    first.closeIt();
    expect(first.isOpen()).toBe(false);

    second.openIt();
    expect(second.isOpen()).toBe(true);
    expect(second.status()).toBe('');
    second.startExport();
    accepted(
      aJob({ id: 'e-2' as ExportJobId, ratee: null, status: 'PROCESSING' }),
    );

    expect(requests[1].body).toEqual({
      cycleId: CYCLE.id,
      rateeId: null,
      format: 'XLSX',
    });
    expect(second.status()).toMatch(/^Processing /);
    second.closeIt();
    first.openIt();
    expect(first.status()).toMatch(/^Queued /);

    vi.advanceTimersByTime(3_000);
    expect(readings.map(({ id }) => id).sort()).toEqual([JOB_ID, 'e-2']);
  });

  describe('given one format, as one reviewee’s report gives it PDF', () => {
    it('is one button, Export PDF, with the download icon: no chevron, no menu, nothing that offers another format', () => {
      const { control } = render(PdfOnlyComponent);
      const { button, host } = control('first');

      expect(text(button)).toBe('Export PDF');
      expect(button.type).toBe('button');
      expect(button.classList.contains('primary')).toBe(true);
      expect(button.querySelector('use')?.getAttribute('href')).toBe(
        '#i-download',
      );
      expect(host.querySelectorAll(':scope > button')).toHaveLength(1);
      expect(
        host.querySelector('[aria-haspopup], [role="menu"], .split'),
      ).toBeNull();
    });

    it('opens the dialog with no format to choose, and asks for a PDF, whatever format the store began with', () => {
      const { control, requests, accepted, read } = render(PdfOnlyComponent);
      const first = control('first');

      first.openIt();

      expect(first.isOpen()).toBe(true);
      expect(first.dialog()?.querySelector('fieldset, input')).toBeNull();
      expect(text(first.dialog()?.querySelector('h2'))).toBe('Export report');

      first.startExport();

      expect(requests.map(({ body }) => body)).toEqual([
        { cycleId: CYCLE.id, rateeId: RATEE.id, format: 'PDF' },
      ]);

      accepted(aJob({ format: 'PDF' }));
      read(completed({ format: 'PDF' }));

      expect(
        text(first.dialog()?.querySelector('.modal-actions .btn:not(.quiet)')),
      ).toBe('Download PDF');
    });

    it('does nothing on Escape or on a press elsewhere, having no menu to close', () => {
      const { control, settle, root } = render(PdfOnlyComponent);
      const { host, isOpen } = control('first');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      (root.querySelector('h1') as HTMLElement).dispatchEvent(
        new Event('pointerdown', { bubbles: true }),
      );
      settle();

      expect(host.querySelectorAll(':scope > button')).toHaveLength(1);
      expect(isOpen()).toBe(false);
    });
  });

  describe('when the sign-in session ends', () => {
    it('gives its place to the signed-out dialog at once, so that one dialog is open over the page', () => {
      const { fixture, control, session, accepted, signedOutDialog } = render();
      const first = control('first');
      first.openIt();
      first.startExport();
      accepted(aJob());
      expect(first.isOpen()).toBe(true);

      session.ended.set(true);
      // One drawing of the page: the signed-out dialog takes the place in that one.
      fixture.detectChanges();

      expect(first.isOpen()).toBe(false);
      expect(signedOutDialog().hasAttribute('open')).toBe(true);
      expect(text(signedOutDialog().querySelector('h2'))).toBe(
        'You have been signed out.',
      );
    });

    it('opens its dialog again on the same job when the same person has signed in again, and reads the job at once', () => {
      const {
        control,
        requests,
        readings,
        session,
        accepted,
        settle,
        signedOutDialog,
      } = render();
      const first = control('first');
      first.openIt();
      first.startExport();
      accepted(aJob());
      session.ended.set(true);
      settle();

      session.ended.set(false);
      session.restored.next();
      settle();
      settle();

      expect(signedOutDialog().hasAttribute('open')).toBe(false);
      expect(first.isOpen()).toBe(true);
      expect(first.status()).toMatch(/^Queued /);
      expect(readings.map(({ id }) => id)).toEqual([JOB_ID]);
      expect(requests).toHaveLength(1);

      // Closing it then returns focus to the control, not to nowhere.
      first.closeIt();
      expect(document.activeElement).toBe(first.button);
    });

    it('opens nothing afterwards when its dialog was closed', () => {
      const { control, session, settle } = render();
      const first = control('first');

      session.ended.set(true);
      settle();
      session.ended.set(false);
      session.restored.next();
      settle();
      settle();

      expect(first.isOpen()).toBe(false);
      first.openIt();
      expect(first.isOpen()).toBe(true);
    });
  });
});
