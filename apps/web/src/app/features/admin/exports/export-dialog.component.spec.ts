import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  CreateExportJobRequest,
  ExportFormat,
  ExportJobDetail,
  ExportJobId,
  PersonRef,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { SessionService } from '../../../core/auth';
import { ExportDialogComponent } from './export-dialog.component';
import { ExportJobStore } from './export-job.store';
import { ExportJobsService } from './export-jobs.service';
import {
  CYCLE,
  JOB_ID,
  RATEE,
  aJob,
  completed,
  refusedWith,
} from './export.testing';

// The unit runner's document does not open a dialog. These stand-ins set and clear the
// open attribute as the platform does; that the browser really holds focus inside is
// asserted by the shared dialog's browser check and by this feature's captures.
function standInForTheDialogElement(): void {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

@Component({
  imports: [ExportDialogComponent],
  // As the export control provides it: one store for one control.
  providers: [ExportJobStore],
  template: `
    <main>
      <h1>Tansy Wynn Lowe</h1>
      <button type="button" id="opener" (click)="open.set(true)">
        Export as CSV or XLSX
      </button>
    </main>
    @if (formats(); as formats) {
      <app-export-dialog
        [(open)]="open"
        [cycle]="cycle"
        [ratee]="ratee()"
        [formats]="formats"
      />
    } @else {
      <app-export-dialog [(open)]="open" [cycle]="cycle" [ratee]="ratee()" />
    }
  `,
})
class HostComponent {
  readonly open = signal(false);
  /** The formats handed to the dialog; null leaves it its own. */
  readonly formats = signal<readonly ExportFormat[] | null>(null);
  readonly cycle = CYCLE;
  readonly ratee = signal<PersonRef | null>(RATEE);
}

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** What an alert says, as one line: what happened, then what to do. */
const said = (alert: Element | null) =>
  Array.from(alert?.querySelectorAll('p') ?? [], text).join(' ');

function render({
  ratee = RATEE as PersonRef | null,
  formats = null as readonly ExportFormat[] | null,
} = {}) {
  standInForTheDialogElement();
  const requests: {
    body: CreateExportJobRequest;
    answer: Subject<ExportJobDetail>;
  }[] = [];
  const readings: { id: ExportJobId; answer: Subject<ExportJobDetail> }[] = [];
  const downloads: { id: ExportJobId; answer: Subject<void> }[] = [];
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
    download: (id) => {
      const answer = new Subject<void>();
      downloads.push({ id, answer });
      return answer;
    },
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ExportJobsService, useValue: jobs },
      {
        provide: SessionService,
        useValue: { ended: signal(false), restored: new Subject<void>() },
      },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.ratee.set(ratee);
  fixture.componentInstance.formats.set(formats);
  const root = fixture.nativeElement as HTMLElement;
  // Attached, so that focus can be seen to move and styles to apply.
  document.body.appendChild(root);
  fixture.detectChanges();

  const dialog = root.querySelector('dialog') as HTMLDialogElement;
  const opener = root.querySelector('#opener') as HTMLButtonElement;
  const confirming = () =>
    dialog.querySelector(
      '.modal-actions .btn:not(.quiet)',
    ) as HTMLButtonElement;
  const wayBack = () =>
    dialog.querySelector('.modal-actions .btn.quiet') as HTMLButtonElement;
  const press = (control: HTMLElement) => {
    control.click();
    fixture.detectChanges();
  };
  const context = {
    fixture,
    root,
    dialog,
    opener,
    requests,
    readings,
    downloads,
    confirming,
    wayBack,
    press,
    radios: () =>
      Array.from(
        dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
      ),
    status: () => dialog.querySelector('[role="status"]'),
    refusal: () => dialog.querySelector('.alert[role="alert"]:not(.caution)'),
    stale: () => dialog.querySelector('.alert.caution'),
    /** Whether the confirming button is on show: the dialog has something to confirm. */
    offersToConfirm: () => getComputedStyle(confirming()).display !== 'none',
    openIt() {
      opener.focus();
      press(opener);
    },
    escape() {
      const key = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      (document.activeElement ?? dialog).dispatchEvent(key);
      // What the platform does with Escape unless a handler refuses it.
      if (!key.defaultPrevented) dialog.close();
      fixture.detectChanges();
    },
    /** Opens the dialog, starts an export and has the request answered with a job. */
    start(job = aJob()) {
      context.openIt();
      press(confirming());
      requests[requests.length - 1].answer.next(job);
      fixture.detectChanges();
    },
    /** Lets the time to the next reading pass and answers it. */
    read(job: ExportJobDetail) {
      vi.advanceTimersByTime(3_000);
      readings[readings.length - 1].answer.next(job);
      fixture.detectChanges();
    },
  };
  return context;
}

describe('ExportDialogComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-11-26T06:30:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  describe('before an export is started', () => {
    it('is named by its title, and focus starts in the radio group, on the format that is chosen', () => {
      const { dialog, radios, openIt } = render();

      openIt();

      const title = dialog.querySelector('h2');
      expect(dialog.hasAttribute('open')).toBe(true);
      expect(text(title)).toBe('Export report');
      expect(dialog.getAttribute('aria-labelledby')).toBe(title?.id);
      // As the platform does when Tab enters a radio group: the chosen one, XLSX.
      expect(document.activeElement).toBe(radios()[1]);
      expect(radios()[1].checked).toBe(true);
    });

    it('starts focus on the other format once that is the one chosen, and choosing does not move it', () => {
      const { radios, wayBack, press, openIt } = render();
      openIt();

      radios()[0].focus();
      press(radios()[0]);
      expect(document.activeElement).toBe(radios()[0]);

      press(wayBack());
      openIt();

      expect(radios()[0].checked).toBe(true);
      expect(document.activeElement).toBe(radios()[0]);
    });

    it('says in words that the export is that reviewee’s report in that cycle', () => {
      const { dialog, openIt } = render();

      openIt();

      expect(text(dialog.querySelector('p'))).toBe(
        'The report for Tansy Wynn Lowe in Mid-year 360 review 2026',
      );
    });

    it('says that a whole cycle covers every reviewee', () => {
      const { dialog, openIt } = render({ ratee: null });

      openIt();

      expect(text(dialog.querySelector('p'))).toBe(
        "Every reviewee's report in Mid-year 360 review 2026",
      );
    });

    it('offers a file format, XLSX chosen, and no control by which the scope could change', () => {
      const { dialog, radios, openIt } = render();

      openIt();

      expect(text(dialog.querySelector('fieldset legend'))).toBe('File format');
      expect(
        radios().map((radio) => [
          text(radio.closest('label')),
          radio.value,
          radio.checked,
        ]),
      ).toEqual([
        ['CSV', 'CSV', false],
        ['XLSX', 'XLSX', true],
      ]);
      expect(new Set(radios().map((radio) => radio.name)).size).toBe(1);
      expect(
        dialog.querySelectorAll(
          'select, textarea, a, input:not([type="radio"])',
        ),
      ).toHaveLength(0);
      expect(
        Array.from(dialog.querySelectorAll('button'), (button) => text(button)),
      ).toEqual(['Export report', 'Close']);
    });

    it('says that the file follows the same anonymity rule and is kept for seven days', () => {
      const { dialog, openIt } = render();

      openIt();

      expect(text(dialog)).toContain(
        'The file holds only what the report shows. It is kept for seven days.',
      );
    });

    it('holds its status region from the moment it opens, with nothing in it yet', () => {
      const { status, openIt } = render();

      openIt();

      expect(status()).not.toBeNull();
      expect(text(status())).toBe('');
    });
  });

  describe('given one format, PDF', () => {
    it('offers no format to choose, still says what the file holds and how long it is kept, and focus starts by the shared dialog’s own rule', () => {
      const { dialog, radios, openIt } = render({ formats: ['PDF'] });

      openIt();

      expect(dialog.querySelector('fieldset')).toBeNull();
      expect(radios()).toEqual([]);
      expect(text(dialog)).toContain(
        'The file holds only what the report shows. It is kept for seven days.',
      );
      expect(
        Array.from(dialog.querySelectorAll('button'), (button) => text(button)),
      ).toEqual(['Export report', 'Close']);
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    it('asks for a PDF once the store is set to it, and offers "Download PDF" when the job has completed', () => {
      const { fixture, requests, confirming, start, read } = render({
        formats: ['PDF'],
      });
      // As the control does before it opens the dialog.
      fixture.debugElement.injector.get(ExportJobStore).format.set('PDF');

      start(aJob({ format: 'PDF' }));

      expect(requests[0].body).toEqual({
        cycleId: CYCLE.id,
        rateeId: RATEE.id,
        format: 'PDF',
      });

      read(completed({ format: 'PDF' }));

      expect(text(confirming())).toBe('Download PDF');
    });
  });

  describe('starting an export', () => {
    it('asks for the chosen format with the control’s cycle and reviewee, and is busy meanwhile', () => {
      const { requests, radios, confirming, wayBack, press, openIt } = render();
      openIt();
      press(radios()[0]);

      press(confirming());

      expect(requests.map(({ body }) => body)).toEqual([
        { cycleId: CYCLE.id, rateeId: RATEE.id, format: 'CSV' },
      ]);
      expect(confirming().getAttribute('aria-busy')).toBe('true');
      expect(text(confirming())).toBe('Export report');
      expect(radios()).toHaveLength(2);
      expect(wayBack().disabled).toBe(true);
    });

    it('asks for every reviewee where the control names none', () => {
      const { requests, confirming, press, openIt } = render({ ratee: null });
      openIt();

      press(confirming());

      expect(requests[0].body).toEqual({
        cycleId: CYCLE.id,
        rateeId: null,
        format: 'XLSX',
      });
    });

    it('shows a refusal in an alert above the buttons, with what was chosen still in place', () => {
      const {
        fixture,
        dialog,
        requests,
        radios,
        confirming,
        refusal,
        press,
        openIt,
      } = render();
      openIt();
      press(radios()[0]);
      press(confirming());

      requests[0].answer.error(refusedWith('EXPORT_RESULTS_NOT_READY'));
      fixture.detectChanges();

      expect(said(refusal())).toBe(
        'The results of this cycle are not ready. Try again once they are computed.',
      );
      expect(text(dialog)).not.toContain('A sentence from the server.');
      const actions = dialog.querySelector('.modal-actions') as HTMLElement;
      expect(
        (refusal() as Element).compareDocumentPosition(actions) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(radios().map((radio) => radio.checked)).toEqual([true, false]);
      expect(text(confirming())).toBe('Export report');
      expect(confirming().getAttribute('aria-busy')).toBeNull();
    });
  });

  describe('while the job is followed', () => {
    it.each([
      [
        'QUEUED',
        '#i-not-started',
        'Queued Exports are prepared one at a time. You can close this.',
      ],
      [
        'PROCESSING',
        '#i-in-progress',
        'Processing The file is being prepared. You can close this.',
      ],
    ] as const)(
      '%s is a shape and a word, with nothing to confirm and Close',
      (status, shape, words) => {
        const context = render();

        context.start(aJob({ status }));

        expect(text(context.status())).toBe(words);
        expect(
          context
            .status()
            ?.querySelector('app-status use')
            ?.getAttribute('href'),
        ).toBe(shape);
        expect(context.offersToConfirm()).toBe(false);
        expect(text(context.wayBack())).toBe('Close');
        expect(context.radios()).toHaveLength(0);
      },
    );

    it('closes, and does nothing else, should the button that is taken out ever be pressed', () => {
      // The shared dialog always draws a confirming button; while there is nothing to
      // confirm it is not on show. If it were, it would be a second way to close.
      const context = render();
      context.start();

      context.press(context.confirming());

      expect(context.dialog.hasAttribute('open')).toBe(false);
      expect(context.requests).toHaveLength(1);
      expect(context.downloads).toHaveLength(0);
    });

    it('moves focus to Close when the form gives way to the status', () => {
      const context = render();

      context.start();

      expect(document.activeElement).toBe(context.wayBack());
    });

    it('changes the words of the status region with each change of status, and focus does not move', () => {
      const context = render();
      context.start();
      const region = context.status();
      const focused = document.activeElement;

      context.read(aJob({ status: 'PROCESSING' }));
      expect(text(context.status())).toMatch(/^Processing /);
      expect(document.activeElement).toBe(focused);

      context.read(completed());
      expect(text(context.status())).toMatch(/^Completed /);
      expect(document.activeElement).toBe(focused);
      expect(context.status()).toBe(region);
    });

    it('says that the status could not be read and when it was last known, and keeps the last status', () => {
      const context = render();
      context.start();

      vi.advanceTimersByTime(3_000);
      context.readings[0].answer.error(refusedWith('RATE_LIMITED'));
      context.fixture.detectChanges();

      expect(said(context.stale())).toBe(
        'The status could not be loaded. Last known at 14:30.',
      );
      expect(text(context.status())).toMatch(/^Queued /);

      context.read(aJob({ status: 'PROCESSING' }));
      expect(context.stale()).toBeNull();
    });
  });

  describe('when the job has completed', () => {
    it('offers the download by its format and says until when the file is available', () => {
      const context = render();

      context.start(completed());

      expect(text(context.status())).toBe(
        'Completed Available until 3 Dec 2026, 14:30.',
      );
      expect(
        context.status()?.querySelector('app-status use')?.getAttribute('href'),
      ).toBe('#i-submitted');
      expect(context.offersToConfirm()).toBe(true);
      expect(text(context.confirming())).toBe('Download XLSX');
      expect(text(context.wayBack())).toBe('Close');
      expect(context.dialog.querySelectorAll('a')).toHaveLength(0);
    });

    it('names the download of a CSV file as such', () => {
      const context = render();

      context.start(completed({ format: 'CSV' }));

      expect(text(context.confirming())).toBe('Download CSV');
    });

    it('fetches the file once through the store, and is busy until it is saved', () => {
      const context = render();
      context.start(completed());

      context.press(context.confirming());
      context.press(context.confirming());

      expect(context.downloads.map(({ id }) => id)).toEqual([JOB_ID]);
      expect(context.confirming().getAttribute('aria-busy')).toBe('true');

      context.downloads[0].answer.complete();
      context.fixture.detectChanges();

      expect(context.confirming().getAttribute('aria-busy')).toBeNull();
      expect(context.dialog.hasAttribute('open')).toBe(true);
    });

    it('shows a refused download in an alert, where the person is', () => {
      const context = render();
      context.start(completed());
      context.press(context.confirming());

      context.downloads[0].answer.error(refusedWith('INTERNAL_ERROR'));
      context.fixture.detectChanges();

      expect(said(context.refusal())).toBe(
        'The download failed. Try again. If it keeps happening, quote this reference: req-9.',
      );
      expect(context.dialog.hasAttribute('open')).toBe(true);
      expect(text(context.confirming())).toBe('Download XLSX');
    });

    it('shows the job as Expired, with no download, when the download is refused as expired', () => {
      const context = render();
      context.start(completed());
      context.press(context.confirming());

      context.downloads[0].answer.error(refusedWith('EXPORT_EXPIRED'));
      context.readings[0].answer.next(completed({ status: 'EXPIRED' }));
      context.fixture.detectChanges();

      expect(text(context.status())).toBe(
        'Expired This file is no longer available.',
      );
      expect(context.status()?.querySelector('app-status svg')).toBeNull();
      expect(context.offersToConfirm()).toBe(false);
      expect(said(context.refusal())).toBe(
        'This file is no longer available. Files are kept for seven days.',
      );
      expect(document.activeElement).toBe(context.wayBack());
    });
  });

  describe('when the job has failed', () => {
    it('shows the label, the sentence and the reference to quote, and never a stored value', () => {
      const context = render();

      context.start(
        aJob({ status: 'FAILED', failureReason: 'INTERRUPTED_BY_RESTART' }),
      );

      expect(text(context.status())).toBe(
        'Failed Orbit 360 restarted. Orbit 360 restarted while this export was being prepared. Export it again.',
      );
      expect(
        context.status()?.querySelector('app-status use')?.getAttribute('href'),
      ).toBe('#i-warning');
      expect(text(context.dialog)).toContain(`Reference: ${JOB_ID}`);
      expect(text(context.dialog)).not.toMatch(/INTERRUPTED|FAILED|_/);
      expect(context.offersToConfirm()).toBe(false);
      expect(text(context.wayBack())).toBe('Close');
    });
  });

  describe('closing', () => {
    it('closes on Escape and returns focus to the control that opened it', () => {
      const { dialog, opener, openIt, escape } = render();
      openIt();

      escape();

      expect(dialog.hasAttribute('open')).toBe(false);
      expect(document.activeElement).toBe(opener);
    });

    it('changes nothing about the job: it is followed while closed and shown where it stands when opened again', () => {
      const context = render();
      context.start();

      context.press(context.wayBack());
      expect(context.dialog.hasAttribute('open')).toBe(false);
      expect(context.requests).toHaveLength(1);

      context.read(aJob({ status: 'PROCESSING' }));
      context.openIt();

      expect(text(context.status())).toMatch(/^Processing /);
      expect(context.radios()).toHaveLength(0);
      expect(context.requests).toHaveLength(1);
      expect(document.activeElement).toBe(context.wayBack());
    });
  });
});
