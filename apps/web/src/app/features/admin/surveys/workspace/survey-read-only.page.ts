import { CanDirective } from '../../../../shared/ui/can.directive';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BreadcrumbsComponent,
  type Crumb,
  IconComponent,
  PAGE_HEADER,
  StatusComponent,
  formatDate,
} from '../../../../shared/ui';
import type { DraftQuestion } from '../draft/draft-model';
import { summaryOf } from '../draft/review-summary';
import { PictureEditorComponent } from '../images/picture-editor.component';
import { SurveyImagesStore } from '../images/survey-images.store';
import { DISPLAY_MODE_LABEL, SURVEY_STATUS } from '../interim/survey-labels';
import { QuestionFactsComponent } from '../preview/question-facts.component';
import { PREVIEW } from '../step.guard';
import { SurveyDraftStore } from '../survey-draft.store';

const counted = (count: number, one: string): string =>
  `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * A survey that has no draft to edit, published or archived:
 * its title, its state, its latest version and all of its content, read from the frozen
 * copy of that version: a summary card, then one card for
 * each section with a compact row for each question, and the version beside them. There
 * is no field, no list of steps and no save control, and no inert rating
 * control; what it offers is what the rules allow and what is built:
 * the way back and the preview.
 *
 * The one exception is pictures: they live beside the versions, not
 * inside them, so each section and each question carries its picture editor, and a
 * picture can be added, replaced, described, reordered or removed while a cycle runs,
 * without a new draft. Nothing else on this page changes the survey.
 */
@Component({
  selector: 'app-survey-read-only-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    BreadcrumbsComponent,
    IconComponent,
    StatusComponent,
    QuestionFactsComponent,
    PictureEditorComponent,
    CanDirective,
  ],
  // The survey's pictures, read once for every section and question shown.
  providers: [SurveyImagesStore],
  templateUrl: './survey-read-only.page.html',
  styleUrl: './survey-read-only.page.scss',
})
export class SurveyReadOnlyPage {
  protected readonly store = inject(SurveyDraftStore);

  protected readonly status = SURVEY_STATUS;
  protected readonly preview = PREVIEW;

  protected readonly crumbs = computed<readonly Crumb[]>(() => [
    { label: 'Surveys', link: '/admin/surveys', icon: 'survey' },
    { label: this.store.server()?.definition.title ?? 'Survey' },
  ]);

  protected readonly summary = computed(() => summaryOf(this.store.draft()));

  /** What the ends of a rating scale mean, where the author named them: "1 Rarely to 5 Consistently". */
  protected ends(question: DraftQuestion): string {
    if (question.type !== 'RATING') return '';
    const { min, max, minLabel, maxLabel } = question.scale;
    if (!minLabel?.trim() && !maxLabel?.trim()) return '';
    const end = (value: number, label: string | null) => `${value}${label?.trim() ? ` ${label.trim()}` : ''}`;
    return `${end(min, minLabel)} to ${end(max, maxLabel)}`;
  }

  protected readonly changedOn = computed(() => {
    const at = this.store.server()?.updatedAt;
    return at ? formatDate(at) : '';
  });

  protected readonly holds = computed(() => {
    const summary = summaryOf(this.store.draft());
    return `${counted(summary.sectionCount, 'section')}, ${counted(summary.questionCount, 'question')}, ${DISPLAY_MODE_LABEL[summary.displayMode].toLowerCase()}`;
  });
}
