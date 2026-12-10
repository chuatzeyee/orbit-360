import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
} from '@angular/core';
import type { CycleRef, ExportFormat, PersonRef } from '@orbit360/contract';
import {
  DialogComponent,
  IconComponent,
  StatusComponent,
  uniqueName,
} from '../../../shared/ui';
import { ExportJobStore } from './export-job.store';
import {
  FORMAT,
  KEPT_AND_ANONYMOUS,
  STATUS,
  TABLE_FORMATS,
  downloadLabel,
  failureOf,
  staleWords,
  standingLine,
  whatIsExported,
} from './export-words';

const CLOSE = 'Close';

// The shared dialog's quiet button, which names the way back.
const WAY_BACK = '.modal-actions > .btn.quiet';
const CHOSEN_FORMAT = 'input[type="radio"]:checked';

/**
 * The export dialog, on the shared dialog: first the small
 * form, then the job's status as a shape and a word. It says in words what is exported
 * and offers no control for the scope, which its two inputs decide.
 *
 * The job is the store's, not the dialog's: closing changes nothing about it, and
 * opening again shows it where it now stands.
 */
@Component({
  selector: 'app-export-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, IconComponent, StatusComponent],
  host: { '[class.nothing-to-confirm]': '!action()' },
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="heading()"
      icon="download"
      tone="emerald"
      [confirmLabel]="action()?.label ?? close"
      [backLabel]="close"
      [busy]="busy()"
      (confirmed)="confirm()"
    >
      <p>{{ what() }}</p>
      @if (!store.job()) {
        @if (formats().length > 1) {
          <fieldset class="choices">
            <legend>File format</legend>
            @for (format of formats(); track format) {
              <label class="check">
                <input
                  type="radio"
                  [name]="group"
                  [value]="format"
                  [checked]="store.format() === format"
                  (change)="store.format.set(format)"
                />
                {{ formatWord[format] }}
              </label>
            }
          </fieldset>
        }
        <p>{{ keptAndAnonymous }}</p>
      }
      <!-- Present from the moment the dialog opens, so that each change is announced. -->
      <p role="status">
        @if (standing(); as standing) {
          <!-- The spaces are kept, so that the region reads as words when it is announced. -->
          <app-status [shape]="standing.shape">{{ standing.word }}</app-status
          >&ngsp;
          @if (standing.label) {
            <strong>{{ standing.label }}.</strong>&ngsp;
          }
          {{ standing.line }}
        }
      </p>
      @if (standing()?.reference; as reference) {
        <p>Reference: {{ reference }}</p>
      }
      @for (notice of notices(); track notice.happened) {
        <div class="alert" [class.caution]="notice.caution" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ notice.happened }}</p>
            @if (notice.next) {
              <p>{{ notice.next }}</p>
            }
          </div>
        </div>
      }
    </app-dialog>
  `,
  styles: `
    // The shared dialog always draws a confirming button. Until it can be shown with
    // nothing to confirm (the design system, part (a)), the button is taken out here
    // while a job is queued, processing, failed or expired, and the way back stands
    // alone.
    :host(.nothing-to-confirm) ::ng-deep .modal-actions > .btn:not(.quiet) {
      display: none;
    }

    app-status {
      margin-bottom: var(--space-1);
    }
  `,
})
export class ExportDialogComponent {
  readonly open = model(false);
  /** The cycle whose results are exported. */
  readonly cycle = input.required<CycleRef>();
  /** The reviewee whose report is exported; null for every reviewee of the cycle. */
  readonly ratee = input.required<PersonRef | null>();
  /** The formats to choose from. With one there is nothing to choose, and no group is drawn. */
  readonly formats = input<readonly ExportFormat[]>(TABLE_FORMATS);

  protected readonly store = inject(ExportJobStore);
  protected readonly close = CLOSE;
  protected readonly formatWord = FORMAT;
  protected readonly keptAndAnonymous = KEPT_AND_ANONYMOUS;
  protected readonly group = uniqueName('export-format');

  /** "Export report", or "Export reports" for every reviewee of the cycle: the heading and the button that starts it. */
  protected readonly heading = computed(() =>
    this.ratee() ? 'Export report' : 'Export reports',
  );

  protected readonly what = computed(() =>
    whatIsExported(this.cycle(), this.ratee()),
  );

  protected readonly busy = computed(() => {
    const phase = this.store.phase();
    return phase === 'REQUESTING' || phase === 'DOWNLOADING';
  });

  /** Where the job stands: its shape and word, its sentence, and what a failed job adds. */
  protected readonly standing = computed(() => {
    const job = this.store.job();
    if (!job) return null;
    const failed = job.status === 'FAILED';
    return {
      ...STATUS[job.status],
      label: failed ? failureOf(job).label : null,
      line: standingLine(job),
      reference: failed ? job.id : null,
    };
  });

  /** What there is to confirm: starting the export, then the download; otherwise nothing. */
  protected readonly action = computed(() => {
    const job = this.store.job();
    if (!job) {
      return {
        label: this.heading(),
        run: () =>
          this.store.request(this.cycle().id, this.ratee()?.id ?? null),
      };
    }
    return job.status === 'COMPLETED'
      ? { label: downloadLabel(job.format), run: () => this.store.download() }
      : null;
  });

  /** A status that is not current, then a refusal: each in an alert above the buttons. */
  protected readonly notices = computed(() => {
    const refusal = this.store.refusal();
    return [
      ...(this.store.stale()
        ? [{ ...staleWords(this.store.readAt()), caution: true }]
        : []),
      ...(refusal ? [{ ...refusal, caution: false }] : []),
    ];
  });

  /**
   * Where focus belongs when the shared dialog's own rule does not put it there. In
   * the form, on the chosen format, as when Tab enters a group of radio buttons: the
   * shared dialog starts on its first field, chosen or not; with one format there is no
   * group, and the shared rule stands. With nothing to confirm,
   * on the way back: when the dialog opens on a job, and when the button that was
   * pressed has given way to the job's status. Otherwise the shared rule stands.
   */
  private readonly startOfFocus = computed(() => {
    if (!this.store.job()) {
      return this.formats().length > 1 ? CHOSEN_FORMAT : null;
    }
    return this.action() ? null : WAY_BACK;
  });

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const injector = inject(Injector);
    effect(() => {
      const start = this.startOfFocus();
      if (this.open() && start) {
        afterNextRender(() => host.querySelector<HTMLElement>(start)?.focus(), {
          injector,
        });
      }
    });
  }

  protected confirm(): void {
    const action = this.action();
    if (action) {
      action.run();
    } else {
      this.open.set(false);
    }
  }
}
