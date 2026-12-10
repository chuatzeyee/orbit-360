import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  RBL_LIMITS as L,
  type DecimalPlaces,
  type DefinitionProblem,
  type OthersCombination,
  type QuestionRollUp,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import {
  COMBINE_GROUPS,
  GROUP_NAMES,
  OVERALL_ROLL_UP,
  WITHIN_COMPETENCY,
} from '../words';
import { boxOf, keptInRange, typedInRange } from './number-entry';
import { isOffered, offeredChoices } from './offer';
import { problemsAt } from './problems';

const PLACES = [0, 1, 2] as const;

/**
 * *How figures are worked out*: how the
 * groups of others are combined, how a competency's questions are combined, the
 * decimal places and a stricter minimum for averages. Only agreed and built values are
 * offered; a setting with one agreed value is said, not offered as a choice. A template
 * can only add protection: the minimum offered starts at 3 and only raises the cycle's.
 */
@Component({
  selector: 'app-figures-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  templateUrl: './figures-panel.component.html',
  styleUrl: './settings.scss',
})
export class FiguresPanelComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly combineWords = COMBINE_GROUPS;
  protected readonly withinWords = WITHIN_COMPETENCY;
  protected readonly overallWords = OVERALL_ROLL_UP;
  protected readonly combinations = offeredChoices('combineGroups');
  protected readonly rollUps = offeredChoices('withinCompetency');
  protected readonly places = PLACES;
  protected readonly placesOffered = isOffered('DECIMAL_PLACES');
  protected readonly minimumOffered = isOffered('FIGURE_MINIMUM');
  protected readonly minimum = { min: L.minimumMin, max: L.minimumMax };

  protected readonly others = computed(() =>
    this.definition()
      .scoring.othersGroups.map((g) => GROUP_NAMES[g].toLowerCase())
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1'),
  );
  protected readonly gap = computed(() => this.definition().gap);

  protected errorAt(path: string): string {
    return problemsAt(this.problems(), path).join(' ');
  }

  protected setCombine(value: OthersCombination): void {
    const d = this.definition();
    this.changed.emit({
      ...d,
      scoring: { ...d.scoring, combineGroups: value, groupWeights: null },
    });
  }

  protected setWithin(value: QuestionRollUp): void {
    const d = this.definition();
    this.changed.emit({
      ...d,
      scoring: { ...d.scoring, withinCompetency: value },
    });
  }

  protected setPlaces(value: number): void {
    const d = this.definition();
    this.changed.emit({
      ...d,
      display: { ...d.display, decimalPlaces: value as DecimalPlaces },
    });
  }

  protected setRaised(on: boolean): void {
    const d = this.definition();
    this.changed.emit({
      ...d,
      minimums: { ...d.minimums, figures: on ? L.minimumMin + 1 : null },
    });
  }

  /** While typing: kept only once the text is a minimum in range. */
  protected typeMinimum(event: Event): void {
    const value = typedInRange(boxOf(event).value, this.minimum);
    if (value !== null) {
      this.emitMinimum(value);
    }
  }

  /** On leaving the box: brought into range, and the box shows what is kept. */
  protected leaveMinimum(event: Event): void {
    const box = boxOf(event);
    const value = keptInRange(box.value, this.minimum);
    box.value = String(value);
    if (value !== this.definition().minimums.figures) {
      this.emitMinimum(value);
    }
  }

  private emitMinimum(figures: number): void {
    const d = this.definition();
    this.changed.emit({ ...d, minimums: { ...d.minimums, figures } });
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
