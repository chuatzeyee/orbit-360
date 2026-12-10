import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  QUESTION_TYPES,
  RATER_GROUP_TYPES,
  type CommentsBlock,
  type DefinitionProblem,
  type QuestionByQuestionBlock,
  type QuestionFilter,
  type ReportBlock,
  type ReportTemplateDefinition,
  type SurveyDefinition,
} from '@orbit360/contract';
import { NgTemplateOutlet } from '@angular/common';
import { FIELD, IconComponent } from '../../../../shared/ui';
import { GROUP_NAMES, QUESTION_TYPES as TYPE_WORDS } from '../words';
import { type Choice, choicesOf, toggled } from './choices';
import { isOffered } from './offer';
import { problemsAt } from './problems';

/**
 * Which questions and groups a *Question by question* or *Comments* block shows: each list is every one, or those
 * chosen. Sections and questions come from the survey's latest version; a template
 * for one survey may name them. Comments stay by group and are never pooled.
 */
@Component({
  selector: 'app-question-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent, NgTemplateOutlet],
  templateUrl: './question-filters.component.html',
  styleUrl: './settings.scss',
})
export class QuestionFiltersComponent {
  readonly block = input.required<QuestionByQuestionBlock | CommentsBlock>();
  readonly index = input.required<number>();
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly survey = input<SurveyDefinition | null>(null);
  readonly problems = input<readonly DefinitionProblem[]>([]);
  readonly blockChange = output<ReportBlock>();

  protected readonly schemes = computed(() => this.definition().bandSchemes);
  protected readonly bandsOffered = computed(
    () => isOffered('BAND_SETS') && this.schemes().length > 0,
  );
  protected readonly hasMaps = computed(
    () => (this.definition().maps ?? []).length > 0,
  );

  protected readonly sections = computed<readonly Choice[]>(() =>
    (this.survey()?.sections ?? []).map((s) => ({
      value: s.id,
      words: s.name,
    })),
  );
  protected readonly categories = computed<readonly Choice[]>(() => {
    const all = (this.survey()?.sections ?? []).flatMap((s) =>
      s.questions.map((q) => q.category),
    );
    return [...new Set(all)].map((c) => ({ value: c, words: c }));
  });
  protected readonly types: readonly Choice[] = QUESTION_TYPES.map((t) => ({
    value: t,
    words: TYPE_WORDS[t],
  }));
  protected readonly groups: readonly Choice[] = RATER_GROUP_TYPES.map((g) => ({
    value: g,
    words: GROUP_NAMES[g],
  }));
  protected readonly textQuestions = computed<readonly Choice[]>(() =>
    (this.survey()?.sections ?? [])
      .flatMap((s) => s.questions)
      .filter((q) => q.type === 'TEXT')
      .map((q) => ({ value: q.id, words: q.title })),
  );

  protected errorAt(setting: string): string {
    return problemsAt(
      this.problems(),
      `blocks.${this.index()}.${setting}`,
    ).join(' ');
  }

  protected pathOf(setting: string): string {
    return `blocks.${this.index()}.${setting}`;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected text(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected patch(changes: Readonly<Record<string, unknown>>): void {
    this.blockChange.emit({ ...this.block(), ...changes } as ReportBlock);
  }

  protected chosen(values: readonly string[] | null, all: readonly Choice[]) {
    return choicesOf(values, all);
  }

  /** "Every one" ticked: the list is `null`; unticked: every one is chosen, to be narrowed. */
  protected setEvery(
    key: keyof QuestionFilter | 'groups' | 'questionIds',
    every: boolean,
    all: readonly Choice[],
  ): void {
    const list = every ? null : all.map((c) => c.value);
    this.setList(key, list);
  }

  protected toggle(
    key: keyof QuestionFilter | 'groups' | 'questionIds',
    current: readonly string[] | null,
    value: string,
    on: boolean,
  ): void {
    this.setList(key, toggled(current ?? [], value, on));
  }

  protected setShowBand(on: boolean): void {
    this.patch({
      showBand: on,
      bandSchemeKey: on ? (this.schemes()[0]?.key ?? null) : null,
    });
  }

  private setList(key: string, list: readonly string[] | null): void {
    const block = this.block();
    if (block.kind === 'COMMENTS') {
      this.patch({ [key]: list });
      return;
    }
    this.patch({ filter: { ...block.filter, [key]: list } });
  }

  protected setByMap(on: boolean): void {
    const block = this.block();
    if (block.kind !== 'QUESTION_BY_QUESTION') return;
    this.patch({ filter: { ...block.filter, competencyQuestionsByMap: on } });
  }
}
