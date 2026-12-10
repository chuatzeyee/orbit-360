import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { SurveyId } from '@orbit360/contract';
import {
  IconComponent,
  type Step,
  StepperComponent,
  TabPanelComponent,
  TabsComponent,
} from '../../../../shared/ui';
import { SurveyImagesComponent } from '../../../../shared/ui/survey-images/survey-images.component';
import type { DraftSection } from '../draft/draft-model';
import { STEP_NAME, WIZARD_STEPS } from '../draft/draft-rules';
import { OVERVIEW } from '../step.guard';
import { NEW_SURVEY, SurveyDraftStore } from '../survey-draft.store';
import { QuestionViewComponent } from './question-view.component';
import { PICTURES_NOT_READ, picturesOfSurvey } from './survey-pictures.reader';

const SURVEYS = '/admin/surveys';
/** The key of the tab that shows the survey as someone rating themselves sees it. */
const SELF = 'SELF';

interface Shown {
  readonly section: DraftSection;
  /** The section's position, counted from 1. */
  readonly position: number;
  /** How many questions come before the section's first. */
  readonly before: number;
}

/**
 * The survey as a reviewer will see it: a page, not a dialog,
 * headed by a line saying that it is a preview and a link back to where the person
 * came from. It draws the store's working copy, so opened from the
 * wizard it shows the survey as it stands on screen, saved or not, makes no request
 * for the survey and saves nothing; opened from the list,
 * the workspace has read the survey for it.
 *
 * Two tabs switch between the wording for a colleague and for a self-assessment. A survey shown one section at a time has the form's own list of
 * sections and foot buttons, which only move; a survey shown all at once is one page. Every control is in its read-only state, with no answer.
 *
 * The survey's pictures, which the working copy does not hold, are the one
 * thing it reads from the server, as they stand now. They show where the form shows
 * them: a section's under its description, a question's under its wording. A survey not yet created has none and reads nothing.
 */
@Component({
  selector: 'app-survey-preview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    IconComponent,
    StepperComponent,
    TabsComponent,
    TabPanelComponent,
    QuestionViewComponent,
    SurveyImagesComponent,
  ],
  templateUrl: './survey-preview.page.html',
  styleUrl: './survey-preview.page.scss',
})
export class SurveyPreviewPage {
  /** Where the preview was opened from, as the address says it; anything unknown is the list. */
  readonly from = input<string>();

  private readonly store = inject(SurveyDraftStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly self = SELF;
  protected readonly draft = this.store.draft;
  protected readonly sections = computed(() => this.draft().sections);
  private readonly shownPictures = picturesOfSurvey(
    computed<SurveyId | null>(() => this.store.server()?.id ?? null),
  );
  protected readonly pictures = computed(() => this.shownPictures().pictures);
  protected readonly picturesFailed = computed(() => this.shownPictures().failed);
  protected readonly picturesNotRead = PICTURES_NOT_READ;
  protected readonly sequential = computed(
    () => this.draft().displayMode === 'SEQUENTIAL',
  );

  /** The tab chosen; the first, for someone rating a colleague, until another is. */
  protected readonly view = signal<string | undefined>(undefined);
  /** The key of the section shown where the survey is one section at a time; the first until another is chosen. */
  private readonly chosen = signal<string | null>(null);

  /** Every section with its position and the number its first question carries on from. */
  private readonly all = computed<readonly Shown[]>(() => {
    let before = 0;
    return this.sections().map((section, at) => {
      const shown = { section, position: at + 1, before };
      before += section.questions.length;
      return shown;
    });
  });
  protected readonly current = computed<Shown | undefined>(
    () =>
      this.all().find(({ section }) => section.key === this.chosen()) ??
      this.all()[0],
  );
  protected readonly currentKey = computed(
    () => this.current()?.section.key ?? '',
  );
  protected readonly visible = computed(() => {
    const current = this.current();
    return this.sequential() ? (current ? [current] : []) : this.all();
  });

  protected readonly steps = computed<readonly Step[]>(() =>
    this.all().map(({ section }) => ({
      id: section.key,
      name: section.name,
      state: 'todo',
      note: `${section.questions.length} ${section.questions.length === 1 ? 'question' : 'questions'}`,
    })),
  );

  protected readonly back = computed(() => {
    const from = this.from();
    const surveyId = this.store.server()?.id ?? NEW_SURVEY;
    const step = WIZARD_STEPS.find((known) => known === from);
    if (step) {
      return {
        words: `Back to ${STEP_NAME[step].toLowerCase()}`,
        link: [SURVEYS, surveyId, step],
      };
    }
    return from === OVERVIEW
      ? { words: 'Back to the survey', link: [SURVEYS, surveyId, OVERVIEW] }
      : { words: 'Back to surveys', link: [SURVEYS] };
  });

  constructor() {
    // A page that opens puts focus on its heading.
    this.focusOn('h1');
  }

  protected neighbour(by: -1 | 1): Shown | null {
    const current = this.current();
    return current ? (this.all()[current.position - 1 + by] ?? null) : null;
  }

  /** Shows another section. The buttons only move: nothing is checked and nothing is saved. */
  protected go(key: string): void {
    this.chosen.set(key);
    this.focusOn('[role="tabpanel"]:not([hidden]) h2');
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => {
        const target = this.host.querySelector<HTMLElement>(selector);
        if (target) {
          target.tabIndex = -1;
          target.focus();
        }
      },
      { injector: this.injector },
    );
  }
}
