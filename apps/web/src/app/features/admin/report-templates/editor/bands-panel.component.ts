import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  BAND_DIRECTIONS,
  BAND_MEANINGS,
  RBL_LIMITS as L,
  type BandDirection,
  type BandMeaning,
  type DefinitionProblem,
  type ReportTemplateDefinition,
  type SurveyDefinition,
} from '@orbit360/contract';
import { FIELD, IconComponent } from '../../../../shared/ui';
import {
  BAND_DIRECTIONS as DIRECTION_WORDS,
  BAND_MEANINGS as MEANING_WORDS,
} from '../words';
import * as edit from './band-edits';
import { isOffered } from './offer';
import { problemsAt, problemsExactlyAt } from './problems';

/**
 * Bands: band sets, each with its name,
 * which way it reads and 2 to 5 bands (a label, the lowest figure as shown that is in
 * it, and whether it marks a strength, an area to develop or neither); and band
 * schemes, which say which set each map is read against. A report always tells a band
 * in words as well as colour.
 */
@Component({
  selector: 'app-bands-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent],
  templateUrl: './bands-panel.component.html',
  styleUrl: './settings.scss',
})
export class BandsPanelComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  /** Shown only, inside a disabled fieldset: no field is marked as required. */
  readonly readOnly = input(false);
  readonly survey = input<SurveyDefinition | null>(null);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly offered = isOffered('BAND_SETS');
  protected readonly limits = L;
  protected readonly directions = BAND_DIRECTIONS;
  protected readonly meanings = BAND_MEANINGS;
  protected readonly directionWords = DIRECTION_WORDS;
  protected readonly meaningWords = MEANING_WORDS;
  protected readonly edit = edit;

  /** The lowest value of the survey's rating scales, where a new set's first band starts. */
  protected readonly scaleMin = computed(() => {
    const mins = (this.survey()?.sections ?? [])
      .flatMap((s) => s.questions)
      .flatMap((q) => (q.type === 'RATING' ? [q.scale.min] : []));
    return mins.length > 0 ? Math.min(...mins) : 1;
  });

  protected errorAt(path: string): string {
    return problemsAt(this.problems(), path).join(' ');
  }

  /** The problems of a whole list only; each item's own are beside it. */
  protected errorOfList(path: string): string {
    return problemsExactlyAt(this.problems(), path).join(' ');
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected setLabel(i: number, j: number, event: Event): void {
    this.changed.emit(
      edit.setBand(this.definition(), i, j, { label: this.text(event) }),
    );
  }

  protected setBound(i: number, j: number, event: Event): void {
    const value = Number(this.text(event));
    if (!Number.isFinite(value)) return;
    this.changed.emit(
      edit.setBand(this.definition(), i, j, { lowerBound: value }),
    );
  }

  protected setMeaning(i: number, j: number, event: Event): void {
    this.changed.emit(
      edit.setBand(this.definition(), i, j, {
        meaning: this.text(event) as BandMeaning,
      }),
    );
  }

  protected setDirection(i: number, event: Event): void {
    this.changed.emit(
      edit.setDirection(
        this.definition(),
        i,
        this.text(event) as BandDirection,
      ),
    );
  }

  protected setOf(schemeIndex: number, mapKey: string): string {
    return (
      this.definition().bandSchemes[schemeIndex]?.byMap.find(
        (b) => b.mapKey === mapKey,
      )?.bandSetKey ?? ''
    );
  }
}
