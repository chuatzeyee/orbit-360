import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  RBL_LIMITS as L,
  type BandShowing,
  type ByRaterGroupLevel,
  type CompetencyOrder,
  type DefinitionProblem,
  type ReportBlock,
  type ReportTemplateDefinition,
  type StrengthsAndAreasBlock,
  type SurveyDefinition,
} from '@orbit360/contract';
import { boxOf, keptInRange, typedInRange } from './number-entry';
import { FIELD, IconComponent } from '../../../../shared/ui';
import {
  BAND_SHOWINGS,
  BLOCK_NAMES,
  BLOCK_PURPOSES,
  COMPETENCY_ORDERS,
  ITEM_LEVELS,
  RATER_GROUP_LEVELS,
  SELECTIONS,
} from '../words';
import { isOffered } from './offer';
import { problemsAt } from './problems';
import { QuestionFiltersComponent } from './question-filters.component';

const COUNT = { min: L.strengthsAndAreasMin, max: L.strengthsAndAreasMax };

/**
 * The settings of one block: its title (1 to 120 characters, plain text),
 * whether it stands beside the next block, and the settings of its kind. Only agreed
 * and built options are offered; a band display is offered only once the template has
 * a band scheme, and maps only once it has maps. What is wrong with a setting is said
 * beside it. It emits the block as changed; the page puts it in place.
 */
@Component({
  selector: 'app-block-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent, QuestionFiltersComponent],
  templateUrl: './block-settings.component.html',
  styleUrl: './settings.scss',
})
export class BlockSettingsComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly index = input.required<number>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  /** Shown only, inside a disabled fieldset: no field is marked as required. */
  readonly readOnly = input(false);
  readonly survey = input<SurveyDefinition | null>(null);
  readonly blockChange = output<ReportBlock>();

  protected readonly names = BLOCK_NAMES;
  protected readonly purposes = BLOCK_PURPOSES;
  protected readonly orders = COMPETENCY_ORDERS;
  protected readonly levels = RATER_GROUP_LEVELS;
  protected readonly itemLevels = ITEM_LEVELS;
  protected readonly selections = SELECTIONS;
  protected readonly showingWords = BAND_SHOWINGS;
  protected readonly limits = L;
  protected readonly count = COUNT;

  protected readonly block = computed(
    () => this.definition().blocks[this.index()],
  );
  protected readonly schemes = computed(() => this.definition().bandSchemes);
  protected readonly hasMaps = computed(
    () => (this.definition().maps ?? []).length > 0,
  );
  protected readonly showings = computed<readonly BandShowing[]>(() => {
    if (this.schemes().length === 0 || !isOffered('BAND_SETS'))
      return ['FIGURES'];
    return isOffered('BAND_ONLY')
      ? ['FIGURES', 'BANDS', 'FIGURES_AND_BANDS']
      : ['FIGURES', 'FIGURES_AND_BANDS'];
  });
  protected readonly raterLevels = computed<readonly ByRaterGroupLevel[]>(
    () => [
      'COMPETENCIES',
      ...(this.hasMaps() ? (['MAPS_AND_COMPETENCIES'] as const) : []),
      'COMPETENCIES_AND_QUESTIONS',
    ],
  );
  protected readonly byBandOffered = computed(
    () => isOffered('BY_BAND') && this.schemes().length > 0,
  );

  /** What is wrong at a setting of this block, in one line for its field. */
  protected errorAt(setting: string): string {
    return problemsAt(
      this.problems(),
      `blocks.${this.index()}.${setting}`,
    ).join(' ');
  }

  /** The block's own problems that belong to no one setting. */
  protected readonly blockErrors = computed(() =>
    this.problems()
      .filter((p) => p.path === `blocks.${this.index()}`)
      .map((p) => p.message),
  );

  protected pathOf(setting: string): string {
    return `blocks.${this.index()}.${setting}`;
  }

  protected text(event: Event): string {
    return (
      event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    ).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** The block with some of its settings changed; the kind never changes. */
  protected patch(changes: Readonly<Record<string, unknown>>): void {
    this.blockChange.emit({ ...this.block(), ...changes } as ReportBlock);
  }

  protected setOrder(event: Event): void {
    this.patch({ order: this.text(event) as CompetencyOrder });
  }

  protected setLevel(event: Event): void {
    this.patch({ level: this.text(event) });
  }

  protected setRaterLevel(event: Event): void {
    // Every map is shown (`mapKeys` null): choosing some of them is not offered yet.
    this.patch({ level: this.text(event) as ByRaterGroupLevel, mapKeys: null });
  }

  protected setShowing(event: Event): void {
    const showing = this.text(event) as BandShowing;
    this.patch({
      showing,
      bandSchemeKey:
        showing === 'FIGURES' ? null : (this.schemes()[0]?.key ?? null),
    });
  }

  protected setCommentCounts(on: boolean): void {
    this.patch({ commentCounts: on, commentLabel: on ? 'Comments' : null });
  }

  protected setSelection(kind: string): void {
    const block = this.block() as StrengthsAndAreasBlock;
    if (kind === block.selection.kind) return;
    this.patch({
      selection:
        kind === 'BY_BAND'
          ? {
              kind: 'BY_BAND',
              bandSchemeKey: this.schemes()[0]?.key ?? '',
              countsPerMap: false,
            }
          : { kind: 'HIGHEST_AND_LOWEST', strengths: 3, areas: 3 },
    });
  }

  /** While typing: kept only once the text is a count in range. */
  protected typeCount(which: 'strengths' | 'areas', event: Event): void {
    const value = typedInRange(boxOf(event).value, COUNT);
    if (value !== null) {
      this.setCount(which, value);
    }
  }

  /** On leaving the box: brought into range, and the box shows what is kept. */
  protected leaveCount(which: 'strengths' | 'areas', event: Event): void {
    const box = boxOf(event);
    const value = keptInRange(box.value, COUNT);
    box.value = String(value);
    this.setCount(which, value);
  }

  private setCount(which: 'strengths' | 'areas', value: number): void {
    const block = this.block() as StrengthsAndAreasBlock;
    if (block.selection.kind !== 'HIGHEST_AND_LOWEST') return;
    if (block.selection[which] === value) return;
    this.patch({ selection: { ...block.selection, [which]: value } });
  }

  protected setSelectionScheme(event: Event): void {
    const block = this.block() as StrengthsAndAreasBlock;
    if (block.selection.kind !== 'BY_BAND') return;
    this.patch({
      selection: { ...block.selection, bandSchemeKey: this.text(event) },
    });
  }

  protected setCountsPerMap(on: boolean): void {
    const block = this.block() as StrengthsAndAreasBlock;
    if (block.selection.kind !== 'BY_BAND') return;
    this.patch({ selection: { ...block.selection, countsPerMap: on } });
  }
}
