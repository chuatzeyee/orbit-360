import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CYCLE_NAME_MAX_LENGTH,
  CYCLE_PURPOSE_VALUES,
  MAX_PAGE_SIZE,
  type CyclePurpose,
  type OfferedSurveyVersionSummary,
  type PersonSummary,
  type UserId,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SegmentedComponent,
  SkeletonComponent,
  todayInProductTime,
} from '../../../shared/ui';
import { FORM } from '../../admin/cycles/cycle-words';
import { CyclesApi } from '../../admin/cycles/cycles.api';
import {
  NEW_CYCLE,
  createRequestOf,
  problemsOf,
  type FieldMessages,
} from '../../admin/cycles/form/cycle-form.model';
import { SurveyVersionsApi } from '../../admin/surveys/survey-versions.api';
import { PeopleApi } from '../../admin/users/people.api';
import { SetupStore } from '../setup.store';
import { saidOf } from '../setup.words';
import type { WizardStep } from './wizard-step';

/** A date some days after another, both `YYYY-MM-DD`. Whole days in UTC, so no clock change moves it. */
export function daysAfter(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

/** How long the first cycle runs unless its dates are changed. */
const FIRST_CYCLE_DAYS = 28;

/**
 * The first cycle: its name, its dates, what it is for and who is reviewed.
 * It is created as a draft with its reviewees and the assignments the
 * reporting line gives, and nothing is sent to anybody: starting it is done
 * on the cycle's own page. What a cycle is for must be said before it can
 * start, so it is asked here.
 */
@Component({
  selector: 'app-setup-cycle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SegmentedComponent,
    SkeletonComponent,
  ],
  template: `
    @if (have(); as have) {
      <div class="have rise">
        <span class="tick"><app-icon name="check" [size]="18" /></span>
        <b>{{ have }}</b>
        <a class="link" routerLink="/admin/cycles">Cycles</a>
      </div>
    } @else if (versions() === null) {
      <app-skeleton label="Loading surveys" [lines]="4" />
    } @else if (versions()?.length === 0) {
      <div class="have rise">
        <span class="tick wait"><app-icon name="survey" [size]="18" /></span>
        <b>A cycle needs a published survey</b>
        <button type="button" class="link" (click)="toSurvey.emit()">
          First survey
        </button>
      </div>
    } @else {
      <app-field class="rise" label="Name" [error]="problems().name ?? ''">
        <input
          appFieldControl
          name="cycle-name"
          autocomplete="off"
          [attr.maxlength]="nameMax"
          [value]="name()"
          (input)="name.set(valueOf($event))"
        />
      </app-field>
      @if ((versions()?.length ?? 0) > 1) {
        <app-field class="rise" label="Survey">
          <select appFieldControl name="cycle-survey" (change)="version.set(valueOf($event))">
            @for (offered of versions(); track offered.id) {
              <option [value]="offered.id" [selected]="offered.id === version()">
                {{ offered.title }}
              </option>
            }
          </select>
        </app-field>
      }
      <div class="pair rise">
        <app-field label="Starts" [error]="problems().startDate ?? ''">
          <input
            appFieldControl
            type="date"
            name="cycle-start"
            [value]="start()"
            (input)="start.set(valueOf($event))"
          />
        </app-field>
        <app-field label="Ends" [error]="problems().endDate ?? ''">
          <input
            appFieldControl
            type="date"
            name="cycle-end"
            [value]="end()"
            (input)="end.set(valueOf($event))"
          />
        </app-field>
      </div>
      <div class="group rise">
        <span class="lbl" id="setup-purpose">Purpose</span>
        <app-segmented
          class="purpose"
          label="Purpose"
          [options]="purposes"
          [value]="purpose()"
          (valueChange)="purposeChosen($event)"
        />
        @if (problems().purpose; as problem) {
          <p class="said"><app-icon name="warning" [size]="16" />{{ problem }}</p>
        }
      </div>
      <fieldset class="group rise">
        <legend class="lbl">Who is reviewed</legend>
        <label class="row all">
          <input
            type="checkbox"
            name="everyone"
            [checked]="everyone()"
            (change)="everyone.set(checkedOf($event))"
          />
          <span>Everyone</span>
          <span class="n">{{ people().length }}</span>
        </label>
        @if (!everyone()) {
          <ul class="list">
            @for (person of people(); track person.id) {
              <li>
                <label class="row">
                  <input
                    type="checkbox"
                    [name]="'reviewee-' + person.id"
                    [checked]="picked().includes(person.id)"
                    (change)="pick(person.id, checkedOf($event))"
                  />
                  <span>{{ person.displayName }}</span>
                </label>
              </li>
            }
          </ul>
        }
      </fieldset>
    }
    @if (said(); as said) {
      <p class="said" role="alert">
        <app-icon name="warning" [size]="16" />{{ said }}
      </p>
    }
  `,
  styleUrl: './step.scss',
  styles: `
    .group {
      display: grid;
      gap: var(--space-2);
    }
    .lbl {
      font: var(--type-label);
      color: var(--ink);
    }
    .purpose {
      max-width: 100%;
      overflow-x: auto;
    }
    .row {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: var(--target-min);
      cursor: pointer;
    }
    .row input {
      flex: none;
      width: 20px;
      height: 20px;
      accent-color: var(--royal);
    }
    .row .n {
      margin-left: auto;
      color: var(--ink-3);
      font: var(--type-small);
      font-variant-numeric: var(--numerals);
    }
    .all {
      padding: 0 var(--space-4);
      border: 1px solid var(--rule-2);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
    }
    .list {
      max-height: 240px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 0 var(--space-4);
      border: var(--border-hair);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
    }
    .list li + li {
      border-top: var(--border-hair);
    }
    .tick.wait {
      background: var(--amber-wash);
      color: var(--amber-deep);
    }
    button.link {
      margin-left: auto;
    }
  `,
})
export class CycleStepComponent implements WizardStep {
  private readonly cycles = inject(CyclesApi);
  private readonly offered = inject(SurveyVersionsApi);
  private readonly directory = inject(PeopleApi);
  private readonly store = inject(SetupStore);

  /** A cycle needs a published survey: the way back to the step that makes one. */
  readonly toSurvey = output();

  protected readonly nameMax = CYCLE_NAME_MAX_LENGTH;
  protected readonly purposes = CYCLE_PURPOSE_VALUES.map((value) => ({
    value,
    label: value === 'BOTH' ? 'Both' : FORM.purposes[value],
  }));

  /** The survey versions a cycle may use; null until read. */
  protected readonly versions = signal<
    readonly OfferedSurveyVersionSummary[] | null
  >(null);
  protected readonly people = signal<readonly PersonSummary[]>([]);

  protected readonly name = signal('First review');
  protected readonly version = signal('');
  protected readonly start = signal(todayInProductTime());
  protected readonly end = signal(
    daysAfter(todayInProductTime(), FIRST_CYCLE_DAYS),
  );
  protected readonly purpose = signal<CyclePurpose | ''>('');
  protected readonly everyone = signal(true);
  protected readonly picked = signal<readonly UserId[]>([]);
  /** Problems are said once Continue has been pressed, not while the form is still being filled. */
  private readonly asked = signal(false);
  protected readonly said = signal('');
  readonly busy = signal(false);

  private readonly made = computed(() => (this.store.facts().cycles ?? 0) > 0);
  protected readonly have = computed(() => {
    const cycles = this.store.facts().cycles ?? 0;
    return cycles === 0 ? '' : cycles === 1 ? '1 cycle' : `${cycles} cycles`;
  });

  private readonly values = computed(() => ({
    ...NEW_CYCLE,
    name: this.name(),
    surveyVersionId: this.version(),
    startDate: this.start(),
    endDate: this.end(),
    purpose: this.purpose(),
  }));
  protected readonly problems = computed((): FieldMessages =>
    this.asked() ? problemsOf(this.values()) : {},
  );
  readonly ready = computed(
    () => this.made() || (this.versions()?.length ?? 0) > 0,
  );

  constructor() {
    void firstValueFrom(this.offered.onOffer()).then(
      (versions) => {
        this.versions.set(versions);
        this.version.set(versions[0]?.id ?? '');
      },
      (error: unknown) => {
        this.versions.set([]);
        this.said.set(saidOf(error));
      },
    );
    void firstValueFrom(
      this.directory.list({ pageSize: MAX_PAGE_SIZE, status: 'ACTIVE' }),
    ).then(
      (page) => this.people.set(page.items),
      () => undefined,
    );
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checkedOf(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected purposeChosen(value: string | undefined): void {
    const purpose = CYCLE_PURPOSE_VALUES.find((each) => each === value);
    this.purpose.set(purpose ?? '');
  }

  protected pick(id: UserId, on: boolean): void {
    this.picked.update((picked) =>
      on ? [...picked.filter((each) => each !== id), id] : picked.filter((each) => each !== id),
    );
  }

  async carryOn(): Promise<boolean> {
    if (this.made()) {
      return true;
    }
    this.asked.set(true);
    const request = createRequestOf(this.values());
    if (!request) {
      return false;
    }
    this.busy.set(true);
    this.said.set('');
    try {
      const cycle = await firstValueFrom(this.cycles.create(request));
      this.store.cycle.set({ id: cycle.id, name: cycle.name });
      this.store.note({ cycles: (this.store.facts().cycles ?? 0) + 1 });
      const userIds = this.everyone()
        ? this.people().map((person) => person.id)
        : this.picked();
      if (userIds.length > 0) {
        // The cycle exists whatever follows: its own page finishes what could not be done here.
        try {
          await firstValueFrom(this.cycles.addRatees(cycle.id, { userIds }));
          await firstValueFrom(this.cycles.generateAssignments(cycle.id));
        } catch {
          // Said on the cycle's page, where reviewees and assignments are chosen.
        }
      }
      return true;
    } catch (error) {
      this.said.set(saidOf(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
