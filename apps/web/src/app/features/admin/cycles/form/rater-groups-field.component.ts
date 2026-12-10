import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  viewChild,
} from '@angular/core';
import {
  ANONYMOUS_GROUP_TYPES,
  RATER_GROUP_TYPES,
  type RaterGroupType,
} from '@orbit360/contract';
import {
  FIELD,
  FieldComponent,
  GroupChipComponent,
  IconComponent,
  uniqueName,
} from '../../../../shared/ui';
import { RATER_GROUP_MARK, RATER_GROUP_WORD } from '../cycle-labels';
import { FORM } from '../cycle-words';
import { usesAnonymousGroup } from './cycle-form.model';

/** The range a minimum may take: what the stepper keeps to. */
const MINIMUM_LOWEST = 3;
const MINIMUM_HIGHEST = 10;

/**
 * The rater groups a cycle uses, and the one minimum of its anonymous groups.
 * Whether a group is identified or anonymous follows from the group and is
 * said beside it: it is not a setting, so nothing here could make self or manager
 * anonymous. The minimum is offered only while an anonymous group is ticked.
 */
@Component({
  selector: 'app-rater-groups-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, GroupChipComponent, IconComponent],
  template: `
    <fieldset
      class="choices"
      [class.invalid]="!!groupsError()"
      [attr.aria-describedby]="groupsError() ? errorId : null"
    >
      <legend>{{ words.groupsLegend }}</legend>
      @for (group of all; track group; let first = $first) {
        <div class="group">
          <label class="check">
            <input
              type="checkbox"
              [id]="first ? groupsId : null"
              [checked]="groups().includes(group)"
              [attr.aria-describedby]="lineId(group)"
              [attr.aria-invalid]="groupsError() ? 'true' : null"
              (change)="toggle(group, $event)"
            />
            <app-group-chip [group]="mark[group]" [text]="label[group]" />
          </label>
          <p class="small line" [id]="lineId(group)">
            {{ isAnonymous(group) ? words.anonymous : words.identified }}
          </p>
        </div>
      }
      @if (groupsError()) {
        <p class="field-error" [id]="errorId">
          <app-icon name="warning" [size]="16" />
          {{ groupsError() }}
        </p>
      }
    </fieldset>
    @if (anonymous()) {
      <app-field
        class="minimum"
        [label]="words.minimum"
        [hint]="words.minimumHint"
        [error]="minimumError()"
      >
        <button
          type="button"
          class="step"
          [attr.aria-label]="words.minimumFewer"
          [disabled]="stepped() <= lowest"
          (click)="step(-1)"
        >
          <span class="sign" aria-hidden="true">&minus;</span>
        </button>
        <input
          appFieldControl
          type="number"
          inputmode="numeric"
          min="3"
          max="10"
          step="1"
          [value]="minimum()"
          (input)="typed($event)"
        />
        <button
          type="button"
          class="step"
          [attr.aria-label]="words.minimumMore"
          [disabled]="stepped() >= highest"
          (click)="step(1)"
        >
          <span class="sign" aria-hidden="true">+</span>
        </button>
      </app-field>
    }
  `,
  styles: `
    .group + .group {
      margin-top: var(--space-1);
    }

    /* The line stands under its group's name, clear of the box. */
    .line {
      margin-left: calc(20px + var(--space-3));
      color: var(--ink-2);
    }

    .minimum {
      margin-top: var(--space-6);
      max-width: 22rem;
    }

    /* A compact stepper: minus, the figure, plus. */
    .minimum ::ng-deep .input-wrap {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .minimum input {
      width: 5rem;
      text-align: center;
      font-variant-numeric: var(--numerals);
    }

    .step {
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      border: 1px solid var(--rule-strong);
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--ink);
      cursor: pointer;
      transition: background var(--motion-press) var(--ease);
    }

    .sign {
      font: 500 1.25rem/1 var(--font-body);
    }

    .step:hover:not(:disabled) {
      background: var(--paper-sunk);
    }

    .step:focus-visible {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: var(--focus-offset);
    }

    .step:disabled {
      color: var(--ink-3);
      border-color: var(--rule-2);
      cursor: default;
    }

    .check app-group-chip {
      vertical-align: middle;
    }
  `,
})
export class RaterGroupsFieldComponent {
  readonly groups = model.required<readonly RaterGroupType[]>();
  /** The minimum as typed. */
  readonly minimum = model.required<string>();
  readonly groupsError = input('');
  readonly minimumError = input('');

  /** The first checkbox: where a link of the error summary leads for the groups. */
  readonly groupsId = uniqueName('rater-groups');
  private readonly minimumField = viewChild(FieldComponent);
  /** The minimum's control, where it is drawn. */
  readonly minimumId = computed(() => this.minimumField()?.id ?? this.groupsId);

  protected readonly words = FORM;
  protected readonly all = RATER_GROUP_TYPES;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly lowest = MINIMUM_LOWEST;
  protected readonly highest = MINIMUM_HIGHEST;
  /** The minimum as a whole number, for the stepper; the lowest allowed while it is not one. */
  protected readonly stepped = computed(() => {
    const value = Number(this.minimum());
    return Number.isInteger(value) ? value : MINIMUM_LOWEST;
  });
  protected readonly errorId = `${this.groupsId}-error`;
  protected readonly anonymous = computed(() =>
    usesAnonymousGroup(this.groups()),
  );

  protected isAnonymous(group: RaterGroupType): boolean {
    return (ANONYMOUS_GROUP_TYPES as readonly RaterGroupType[]).includes(group);
  }

  protected lineId(group: RaterGroupType): string {
    return `${this.groupsId}-${group}`;
  }

  protected toggle(group: RaterGroupType, event: Event): void {
    const ticked = (event.target as HTMLInputElement).checked;
    this.groups.update((groups) =>
      ticked
        ? [...groups, group]
        : groups.filter((candidate) => candidate !== group),
    );
  }

  /** One step down or up, kept within 3 to 10. */
  protected step(by: 1 | -1): void {
    const next = Math.min(MINIMUM_HIGHEST, Math.max(MINIMUM_LOWEST, this.stepped() + by));
    this.minimum.set(String(next));
  }

  protected typed(event: Event): void {
    this.minimum.set((event.target as HTMLInputElement).value);
  }
}
