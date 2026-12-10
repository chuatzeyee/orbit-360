import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  RBL_LIMITS as L,
  type DefinitionProblem,
  type QuestionId,
  type ReportTemplateDefinition,
  type SurveyDefinition,
  type SurveyQuestion,
} from '@orbit360/contract';
import { FIELD, IconComponent } from '../../../../shared/ui';
import * as edit from './competency-edits';
import { isOffered } from './offer';
import { problemsAt } from './problems';

/**
 * Competencies and maps: the survey's categories,
 * or the template's own competencies, each a name and its rating questions; the
 * competencies grouped into named maps; and a short label for any question. The
 * template cannot type in a map's figure: every figure is worked out from ratings.
 * Each part is offered only once agreed and built.
 */
@Component({
  selector: 'app-competencies-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent],
  templateUrl: './competencies-panel.component.html',
  styleUrl: './settings.scss',
})
export class CompetenciesPanelComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  /** Shown only, inside a disabled fieldset: no field is marked as required. */
  readonly readOnly = input(false);
  readonly survey = input<SurveyDefinition | null>(null);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly limits = L;
  protected readonly ownOffered = isOffered('OWN_COMPETENCIES');
  protected readonly mapsOffered = isOffered('MAPS');
  protected readonly shortOffered = isOffered('SHORT_LABELS');

  protected readonly competencies = computed(
    () => this.definition().scoring.competencies,
  );
  protected readonly maps = computed(() => this.definition().maps);
  protected readonly ratingQuestions = computed<readonly SurveyQuestion[]>(() =>
    (this.survey()?.sections ?? [])
      .flatMap((s) => s.questions)
      .filter((q) => q.type === 'RATING'),
  );
  protected readonly categories = computed(() => [
    ...new Set(this.ratingQuestions().map((q) => q.category)),
  ]);

  protected errorAt(path: string): string {
    return problemsAt(this.problems(), path).join(' ');
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected holds(index: number, id: QuestionId): boolean {
    return (this.competencies()?.[index]?.questions ?? []).some(
      (q) => q.questionId === id,
    );
  }

  protected elsewhere(index: number, id: QuestionId): string | null {
    return edit.heldElsewhere(this.definition(), index, id);
  }

  protected mapHolds(index: number, key: string): boolean {
    return (this.maps()?.[index]?.competencyKeys ?? []).includes(key);
  }

  protected shortLabelOf(id: QuestionId): string {
    return (
      this.definition().shortLabels.find((s) => s.questionId === id)?.label ??
      ''
    );
  }

  protected readonly edit = edit;
}
