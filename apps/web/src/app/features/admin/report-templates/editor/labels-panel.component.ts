import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  RATER_GROUP_TYPES,
  RBL_LIMITS as L,
  type DefinitionProblem,
  type GroupLabels,
  type RaterGroupType,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { FIELD } from '../../../../shared/ui';
import { GROUP_NAMES } from '../words';
import { isOffered } from './offer';
import { problemsAt } from './problems';

/** The labels a template starts with: the product's own names, so nothing changes until typed. */
const PRODUCT_LABELS: GroupLabels = {
  groups: RATER_GROUP_TYPES.map((g) => ({
    raterGroupType: g,
    label: GROUP_NAMES[g],
  })),
  others: 'Others',
  comments: 'Comments',
};

/**
 * Group labels: the words a report uses for self, each group, the
 * others' combined average and the comments. Wire values, files and the audit keep the
 * product's own names; no two labels may be the same, so peers can never be called
 * Self. The account of anonymity says in these labels which groups are anonymous.
 */
@Component({
  selector: 'app-labels-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  template: `
    @let labels = definition().labels;
    <div class="settings">
      <div class="settings-head">
        <h3 class="item">Group labels</h3>
        <p class="muted small">
          The words reports use for each group. Files and the audit trail keep
          the product’s own names.
        </p>
      </div>
      @if (!offered) {
        <p class="note">Group labels are not available yet.</p>
      } @else {
        <label class="check" data-path="labels">
          <input
            type="checkbox"
            name="useLabels"
            [checked]="labels !== null"
            (change)="use(checked($event))"
          />
          Use this template’s own labels
        </label>
        @if (labels) {
          @for (
            group of labels.groups;
            track group.raterGroupType;
            let i = $index
          ) {
            <app-field
              [label]="'Label for ' + names[group.raterGroupType].toLowerCase()"
              [required]="!readOnly()"
              [error]="errorAt('labels.groups.' + i)"
            >
              <input
                appFieldControl
                name="groupLabel"
                autocomplete="off"
                [attr.data-path]="'labels.groups.' + i + '.label'"
                [attr.maxlength]="limits.groupLabelLength"
                [value]="group.label"
                (input)="setGroup(group.raterGroupType, text($event))"
              />
            </app-field>
          }
          <app-field
            label="Word for the others’ combined average"
            [required]="!readOnly()"
            [error]="errorAt('labels.others')"
          >
            <input
              appFieldControl
              name="othersWord"
              autocomplete="off"
              data-path="labels.others"
              [attr.maxlength]="limits.othersWordLength"
              [value]="labels.others"
              (input)="set({ others: text($event) })"
            />
          </app-field>
          <app-field
            label="Word for comments"
            [required]="!readOnly()"
            [error]="errorAt('labels.comments')"
          >
            <input
              appFieldControl
              name="commentsWord"
              autocomplete="off"
              data-path="labels.comments"
              [attr.maxlength]="limits.groupLabelLength"
              [value]="labels.comments"
              (input)="set({ comments: text($event) })"
            />
          </app-field>
          @if (
            errorAt('labels') &&
            !errorAt('labels.groups') &&
            !errorAt('labels.others') &&
            !errorAt('labels.comments')
          ) {
            <p class="field-error">{{ errorAt('labels') }}</p>
          }
        }
      }
    </div>
  `,
  styleUrl: './settings.scss',
})
export class LabelsPanelComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  /** Shown only, inside a disabled fieldset: no field is marked as required. */
  readonly readOnly = input(false);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly offered = isOffered('GROUP_LABELS');
  protected readonly names = GROUP_NAMES;
  protected readonly limits = L;

  protected errorAt(path: string): string {
    return problemsAt(this.problems(), path).join(' ');
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected use(on: boolean): void {
    this.changed.emit({
      ...this.definition(),
      labels: on ? PRODUCT_LABELS : null,
    });
  }

  protected set(change: Partial<GroupLabels>): void {
    const d = this.definition();
    if (!d.labels) return;
    this.changed.emit({ ...d, labels: { ...d.labels, ...change } });
  }

  protected setGroup(group: RaterGroupType, label: string): void {
    const labels = this.definition().labels;
    if (!labels) return;
    this.set({
      groups: labels.groups.map((g) =>
        g.raterGroupType === group ? { ...g, label } : g,
      ),
    });
  }
}
