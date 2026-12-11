import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  signal,
  untracked,
} from '@angular/core';
import {
  REPORT_EXAMPLES,
  type CycleId,
  type ReportExample,
  type UserId,
} from '@orbit360/contract';
import { DialogComponent, SegmentedComponent } from '../../../../../shared/ui';
import { BuilderStore } from '../builder.store';
import { type Option, CONTROLS, optionsOf } from '../ui/controls';
import { BUILDER, EXAMPLES } from '../words';
import type { DataSource } from './builder-data';

const CHOOSE = '';

/**
 * The results the design is drawn with: made-up ones, or one person's in a
 * closed cycle. A design for one questionnaire takes a closed cycle of it
 * only. Reading a person's results is recorded, so it is asked for, never
 * done unasked.
 */
@Component({
  selector: 'app-results-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, DialogComponent, SegmentedComponent],
  template: `
    <app-dialog
      [(open)]="open"
      heading="Choose results to draw with"
      confirmLabel="Use these results"
      backLabel="Back"
      kind="primary"
      icon="report"
      (confirmed)="use()"
    >
      <p class="intro">
        The builder draws your design with a finished report. It holds only
        what that report may show.
      </p>
      @if (samplesAllowed()) {
        <app-segmented
          label="Results"
          [options]="kinds"
          [value]="kind()"
          (valueChange)="setKind($event ?? 'EXAMPLE')"
        />
      }
      <div class="fields">
        @if (kind() === 'EXAMPLE') {
          <app-b-select
            label="Example"
            [options]="examples"
            [value]="example()"
            (changed)="example.set($any($event))"
          />
        } @else {
          @let cycles = store.data.cycles();
          @let ratees = store.data.ratees();
          <app-b-select
            label="Cycle"
            [options]="cycleOptions()"
            [value]="cycleId()"
            [hint]="
              cycles.kind === 'READY' && cycles.items.length === 0
                ? words.noRuns
                : ''
            "
            [error]="cycles.kind === 'FAILED' ? cycles.message.title : ''"
            (changed)="setCycle($event)"
          />
          <app-b-select
            label="Person"
            [options]="rateeOptions()"
            [value]="rateeId()"
            [disabled]="cycleId() === ''"
            [error]="ratees.kind === 'FAILED' ? ratees.message.title : ''"
            hint="Opening a person's results here is recorded"
            (changed)="rateeId.set($event)"
          />
        }
      </div>
    </app-dialog>
  `,
  styles: `
    .intro {
      margin: 0 0 var(--space-4);
      max-width: 46ch;
    }

    .fields {
      display: grid;
      gap: var(--space-3);
      margin: var(--space-4) 0;
    }
  `,
})
export class ResultsDialogComponent {
  readonly open = model(false);

  protected readonly store = inject(BuilderStore);
  protected readonly words = BUILDER;
  protected readonly kinds = [
    { value: 'EXAMPLE', label: BUILDER.sample },
    { value: 'CYCLE', label: BUILDER.run },
  ];
  protected readonly examples = optionsOf(REPORT_EXAMPLES, EXAMPLES);

  /** Made-up results answer no questionnaire's own sections, so a design for one cannot use them. */
  protected readonly samplesAllowed = computed(
    () => this.store.detail()?.scope !== 'SURVEY',
  );
  private readonly chosenKind = signal<DataSource['kind']>('EXAMPLE');
  protected readonly kind = computed<DataSource['kind']>(() =>
    this.samplesAllowed() ? this.chosenKind() : 'CYCLE',
  );
  protected readonly example = signal<ReportExample>('FIVE_SECTIONS');
  protected readonly cycleId = signal('');
  protected readonly rateeId = signal('');

  protected readonly cycleOptions = computed<readonly Option[]>(() => {
    const cycles = this.store.data.cycles();
    const items = cycles.kind === 'READY' ? cycles.items : [];
    return [
      {
        value: CHOOSE,
        label: cycles.kind === 'LOADING' ? 'Loading' : BUILDER.chooseRun,
      },
      // A cycle of another questionnaire is refused by the server, and the canvas says why.
      ...items.map((cycle) => ({ value: cycle.id, label: cycle.name })),
    ];
  });
  protected readonly rateeOptions = computed<readonly Option[]>(() => {
    const ratees = this.store.data.ratees();
    return [
      {
        value: CHOOSE,
        label: ratees.kind === 'LOADING' ? 'Loading' : BUILDER.choosePerson,
      },
      ...(ratees.kind === 'READY' ? ratees.items : []).map(({ ratee }) => ({
        value: ratee.id,
        label: ratee.displayName,
      })),
    ];
  });

  constructor() {
    effect(() => {
      if (this.open() && this.kind() === 'CYCLE') {
        untracked(() => this.store.data.readCycles());
      }
    });
  }

  protected setKind(kind: string): void {
    this.chosenKind.set(kind === 'CYCLE' ? 'CYCLE' : 'EXAMPLE');
  }

  protected setCycle(id: string): void {
    this.cycleId.set(id);
    this.rateeId.set('');
    if (id !== '') this.store.data.readRatees(id as CycleId);
  }

  protected use(): void {
    const design = this.store.design();
    const detail = this.store.detail();
    const source = this.source();
    if (!design || !detail || !source) return;
    this.store.data.read(design, source, detail.id);
    this.open.set(false);
  }

  private source(): DataSource | null {
    if (this.kind() === 'EXAMPLE') {
      return { kind: 'EXAMPLE', example: this.example() };
    }
    return this.cycleId() === '' || this.rateeId() === ''
      ? null
      : {
          kind: 'CYCLE',
          cycleId: this.cycleId() as CycleId,
          rateeId: this.rateeId() as UserId,
        };
  }
}
