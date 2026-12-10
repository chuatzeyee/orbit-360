import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
} from '@angular/core';
import type { SurveyId } from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { SurveyImagesComponent } from '../../../../shared/ui/survey-images/survey-images.component';
import {
  type Move,
  addQuestion,
  moveQuestion,
  removeQuestion,
} from '../draft/draft-edits';
import {
  type DraftQuestion,
  type DraftSection,
  newKey,
} from '../draft/draft-model';
import { STEP_NAME } from '../draft/draft-rules';
import { MoveButtonsComponent } from '../interim/move-buttons.component';
import { QuestionFactsComponent } from '../preview/question-facts.component';
import { picturesByItem } from '../../../../shared/ui/survey-images/pictures-by-item';
import { SurveyImagesStore } from '../images/survey-images.store';
import { PICTURES_NOT_READ } from '../preview/survey-pictures.reader';
import { SurveyDraftStore } from '../survey-draft.store';
import { QuestionInspectorComponent } from './question-inspector.component';

const counted = (count: number, one: string): string =>
  `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * Step 3 of the wizard: three panels between hairlines. The
 * sections stand in the margin as a list of buttons; the questions of the section shown
 * are a list of buttons in the measure, each with its moves and "Remove"; the inspector
 * of the question selected stands in the aside on a wide screen, and directly beneath
 * its question at 1239 pixels and below. In the document the inspector always follows
 * its question, so the reading order is the same at every width.
 *
 * Selecting is a press on a button, never on a row. The selection is held
 * by key, so removing or moving another question never changes whose settings are shown.
 *
 * Each question's pictures are shown small beneath its card's button, read only: they
 * are read from the server as they stand, and changed in the inspector.
 */
@Component({
  selector: 'app-questions-step',
  providers: [SurveyImagesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    MoveButtonsComponent,
    QuestionFactsComponent,
    QuestionInspectorComponent,
    SurveyImagesComponent,
  ],
  styleUrls: ['./step.scss', './questions-step.component.scss'],
  template: `
    <nav class="sections card" aria-label="Sections">
      <p class="side outline-head" aria-hidden="true">
        <app-icon name="sections" [size]="18" />Outline
      </p>
      <ul>
        @for (each of sections(); track each.key; let at = $index) {
          <li>
            <button
              type="button"
              class="pick"
              [id]="'item-' + each.key"
              [attr.aria-current]="each.key === section()?.key ? 'true' : null"
              (click)="store.selectSection(each.key)"
            >
              <span class="n">{{ at + 1 }}</span>
              <span class="t">{{
                each.name.trim() || 'Section ' + (at + 1)
              }}</span>
              <span class="s">{{ countOf(each) }}</span>
              @if (wrongInSection(each); as wrong) {
                <span class="s bad">
                  <app-icon name="warning" [size]="14" />{{ wrong }}
                </span>
              }
            </button>
          </li>
        }
      </ul>
    </nav>
    <div class="main">
      <!-- The stepper and the section title already say where this is: the step's own heading is for a screen reader. -->
      <div class="vh">
        <p class="step-count">Step 3 of 4</p>
        <h1 class="title">{{ name }}</h1>
        <p class="lede">What each section asks.</p>
      </div>
      @if (section(); as section) {
        <div class="step-body">
          <p class="overline section-place">Section {{ sectionAt() }} of {{ sections().length }}</p>
          <h2 class="title panel-head">
            {{ section.name.trim() || 'This section' }}
          </h2>
          @if (section.questions.length === 0) {
            <p class="none muted">No questions yet</p>
          }
          @if (picturesFailed()) {
            <p class="pictures-note muted" role="status">{{ picturesNotRead }}</p>
          }
          @if (store.messageAt(section.key, 'questions'); as message) {
            <p class="field-error">
              <app-icon name="warning" [size]="16" />
              {{ message }}
            </p>
          }
          <ol class="questions" [style.grid-template-rows]="rows()">
            @for (
              question of section.questions;
              track question.key;
              let at = $index
            ) {
              <li
                class="q card"
                [class.selected]="question.key === selectedKey()"
                [class.warn]="!!wrongIn(question)"
              >
                <button
                  type="button"
                  class="pick"
                  [id]="'item-' + question.key"
                  [attr.aria-expanded]="question.key === selectedKey()"
                  (click)="select(question)"
                >
                  <span class="n">{{ at + 1 }}</span>
                  <span class="t" [class.untitled]="!question.title.trim()">{{
                    question.title.trim() || 'Untitled question'
                  }}</span>
                  <app-question-facts class="s" [question]="question" />
                  @if (wrongIn(question); as wrong) {
                    <span class="s bad">
                      <app-icon name="warning" [size]="14" />{{ wrong }}
                    </span>
                  }
                </button>
                <div class="acts">
                  <app-move-buttons
                    [name]="called(question, at)"
                    [said]="question.title.trim() || 'Question ' + (at + 1)"
                    [position]="at + 1"
                    [count]="section.questions.length"
                    (moved)="move(question, $event)"
                  />
                  <button
                    type="button"
                    class="icon-btn sm bordered remove"
                    title="Remove question"
                    [attr.aria-label]="'Remove ' + called(question, at)"
                    (click)="remove(question)"
                  >
                    <app-icon name="delete" [size]="16" /><span class="vh">Remove</span>
                  </button>
                </div>
                @let images = pictures().ofQuestion(question.key);
                @if (images.length > 0) {
                  <app-survey-images class="q-pictures" size="small" [images]="images" />
                }
              </li>
              @if (question.key === selectedKey()) {
                <li class="inspector" [style.grid-row-start]="at + 1">
                  <section
                    class="card"
                    [attr.aria-label]="'Settings for ' + called(question, at)"
                  >
                    <h3 class="side vh">Question {{ at + 1 }}</h3>
                    <app-question-inspector
                      [question]="question"
                      [position]="at + 1"
                    />
                  </section>
                </li>
              }
            }
            @if (section.questions.length > 0 && selectedKey() === null) {
              <li class="inspector no-selection">
                <app-icon name="scale-settings" [size]="20" />
                <span>Select a question to edit it.</span>
              </li>
            }
            <li class="add">
              <button type="button" class="add-btn" (click)="add(section)">
                <span class="tile t-iris"><app-icon name="add" /></span>
                <span class="add-words">Add question</span>
              </button>
            </li>
          </ol>
        </div>
      }
    </div>
  `,
})
export class QuestionsStepComponent {
  protected readonly store = inject(SurveyDraftStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly name = STEP_NAME.questions;
  protected readonly sections = computed(() => this.store.draft().sections);
  protected readonly section = this.store.selectedSection;
  // One store for the step, shared with the inspector, so that a picture changed
  // there shows on its question's card at once.
  private readonly images = inject(SurveyImagesStore);
  /** The survey's pictures as held for this step; a question's are shown on its card. */
  protected readonly pictures = computed(() => picturesByItem(this.images.images()));
  protected readonly picturesFailed = computed(() => this.images.loadState() === 'FAILED');
  private readonly opensPictures = effect(() => {
    const id: SurveyId | null = this.store.server()?.id ?? null;
    if (id) this.images.open(id);
  });
  protected readonly picturesNotRead = PICTURES_NOT_READ;
  protected readonly selectedKey = computed(
    () => this.store.selectedQuestion()?.key ?? null,
  );

  /** On a wide screen: one row for each question, then one that takes whatever the inspector needs. */
  protected readonly rows = computed(
    () => `repeat(${this.section()?.questions.length ?? 0}, auto) 1fr`,
  );

  /** The question as an accessible name says it: "question 3, Communicates clearly". */
  protected called(question: DraftQuestion, at: number): string {
    const title = question.title.trim();
    return `question ${at + 1}${title ? `, ${title}` : ''}`;
  }

  protected countOf({ questions }: DraftSection): string {
    return questions.length === 0
      ? 'No questions yet'
      : counted(questions.length, 'question');
  }

  /** The position of the section shown, counted from 1. */
  protected readonly sectionAt = computed(
    () => this.sections().findIndex(({ key }) => key === this.section()?.key) + 1,
  );

  /** How much is wrong with a question, once that is to be shown. */
  protected wrongIn(question: DraftQuestion): string {
    const count = this.shownProblems().filter(
      (problem) => problem.questionKey === question.key,
    ).length;
    return count ? `${counted(count, 'problem')} to fix` : '';
  }

  protected wrongInSection(section: DraftSection): string {
    const problems = this.shownProblems().filter(
      (problem) => problem.sectionKey === section.key,
    );
    if (problems.some((problem) => !problem.blocksSave)) {
      return 'Needs a question';
    }
    const questions = new Set(problems.map((problem) => problem.questionKey));
    return questions.size
      ? `${counted(questions.size, 'question')} to fix`
      : '';
  }

  /** A press on a question's button opens its inspector; a second press closes it. */
  protected select(question: DraftQuestion): void {
    const open = this.selectedKey() === question.key;
    this.store.selectQuestion(open ? null : question.key);
  }

  protected add(section: DraftSection): void {
    const key = newKey();
    this.store.edit(addQuestion(section.key, key));
    this.store.selectQuestion(key);
    this.focusOn(`[data-at="${key}:title"] input`);
  }

  protected move(question: DraftQuestion, by: Move): void {
    this.store.edit(moveQuestion(question.key, by));
  }

  /** Removes a question; focus goes to the question that took its place, or to "Add question". */
  protected remove(question: DraftQuestion): void {
    const questions = this.section()?.questions ?? [];
    const at = questions.findIndex(({ key }) => key === question.key);
    this.store.edit(removeQuestion(question.key));
    const left = this.section()?.questions ?? [];
    const next = left[at] ?? left[at - 1];
    this.focusOn(next ? `[id="item-${next.key}"]` : '.add button');
  }

  private shownProblems() {
    return this.store.shows('questions')
      ? this.store.problems().filter((problem) => problem.step === 'questions')
      : [];
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }
}
