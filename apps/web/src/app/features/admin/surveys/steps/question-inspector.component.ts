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
import {
  QUESTION_TYPES,
  type QuestionType,
  RATING_DISPLAYS,
  type RatingDisplay,
  type RatingScale,
  SURVEY_LIMITS,
} from '@orbit360/contract';
import {
  FIELD,
  IconComponent,
  type IconName,
  type Segment,
  SegmentedComponent,
  SwitchComponent,
  uniqueName,
} from '../../../../shared/ui';
import {
  type Move,
  addOption,
  changeOption,
  changeQuestion,
  changeQuestionType,
  changeRating,
  moveOption,
  removeOption,
  setAllowsMultiple,
} from '../draft/draft-edits';
import {
  type DraftOption,
  type DraftQuestion,
  newKey,
} from '../draft/draft-model';
import { PictureEditorComponent } from '../images/picture-editor.component';
import { CanDirective } from '../../../../shared/ui/can.directive';
import { MoveButtonsComponent } from '../interim/move-buttons.component';
import {
  QUESTION_TYPE_LABEL,
  RATING_DISPLAY_LABEL,
} from '../interim/survey-labels';
import { QuestionViewComponent } from '../preview/question-view.component';
import { SurveyDraftStore } from '../survey-draft.store';

const L = SURVEY_LIMITS;
const figure = (value: number): string => value.toLocaleString('en-GB');
const upTo = (max: number): string => `Up to ${figure(max)} characters.`;

/**
 * The third panel of the Questions step: the settings of the
 * question selected. What every question has comes first, then the type as a native
 * select, then the settings of that type alone: a text question asks for nothing
 * further. A change of type keeps the question and gives it
 * the settings a new question of that type starts with.
 *
 * Every control is a native one or one of the design system feature's, so a keyboard reaches each of them. What is wrong is said beside its setting once the person has tried to
 * move on or to save.
 *
 * Last come the question's pictures, which save at once through their own routes and
 * never with the draft; a question not yet saved says to save it
 * first.
 */
@Component({
  selector: 'app-question-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FIELD,
    IconComponent,
    SegmentedComponent,
    SwitchComponent,
    MoveButtonsComponent,
    QuestionViewComponent,
    PictureEditorComponent,
    CanDirective,
  ],
  // The survey's pictures come from the questions step's store, shared with the
  // question cards.
  styleUrl: './question-inspector.component.scss',
  template: `
    @let q = question();
    <div class="looks">
      <div class="looks-head">
        <p class="overline"><app-icon name="preview" [size]="14" />Preview</p>
        <app-segmented
          label="Preview as"
          size="sm"
          [options]="viewers"
          [value]="viewer()"
          (valueChange)="viewer.set($event === 'self' ? 'self' : 'peer')"
        />
      </div>
      <div class="looks-body">
        <app-question-view
          [question]="q"
          [number]="position()"
          [level]="4"
          [selfAssessment]="viewer() === 'self'"
        />
      </div>
    </div>
    <p class="group-head overline"><app-icon name="title" [size]="14" />Content</p>
    <app-field
      label="Title"
      class="dense"
      [required]="true"
      [hint]="hints.title"
      [error]="at('title')"
      [attr.data-at]="q.key + ':title'"
    >
      <input
        appFieldControl
        type="text"
        autocomplete="off"
        [value]="q.title"
        (input)="change({ title: valueOf($event) })"
      />
    </app-field>
    <app-field
      label="Question text"
      [required]="true"
      [hint]="hints.text"
      [error]="at('text')"
      [attr.data-at]="q.key + ':text'"
    >
      <textarea
        appFieldControl
        [value]="q.text"
        (input)="change({ text: valueOf($event) })"
      ></textarea>
    </app-field>
    <app-field
      label="Self-assessment wording"
      [hint]="hints.selfText"
      [error]="at('selfText')"
      [attr.data-at]="q.key + ':selfText'"
    >
      <textarea
        appFieldControl
        [value]="q.selfText ?? ''"
        (input)="change({ selfText: valueOf($event) })"
      ></textarea>
    </app-field>
    <app-field
      label="Category"
      class="dense"
      [required]="true"
      [hint]="hints.category"
      [error]="at('category')"
      [attr.data-at]="q.key + ':category'"
    >
      <input
        appFieldControl
        type="text"
        autocomplete="off"
        [value]="q.category"
        (input)="change({ category: valueOf($event) })"
      />
    </app-field>
    <app-switch
      label="Required"
      [checked]="q.isRequired"
      (checkedChange)="change({ isRequired: $event })"
    />
    <p class="group-head overline"><app-icon name="scale-settings" [size]="14" />Answer</p>
    <app-field label="Type" class="dense" [attr.data-at]="q.key + ':type'">
      <select appFieldControl (change)="setType(valueOf($event))">
        @for (type of types; track type) {
          <option [value]="type" [selected]="q.type === type">
            {{ typeLabel[type] }}
          </option>
        }
      </select>
    </app-field>

    @if (q.type === 'RATING') {
      <div class="settings">
        <fieldset class="choices display">
          <legend>Shown as</legend>
          @for (display of displays; track display) {
            <label class="look-card" [class.on]="q.ratingDisplay === display">
              <input
                type="radio"
                [name]="group"
                [value]="display"
                [checked]="q.ratingDisplay === display"
                (change)="rate({ ratingDisplay: display })"
              />
              <app-icon [name]="displayIcon[display]" [size]="20" />
              {{ displayLabel[display] }}
            </label>
          }
          @if (q.ratingDisplay === 'SLIDER') {
            <p class="field-hint">Numbered buttons are quicker to answer.</p>
          }
        </fieldset>
        <div class="numbers">
          <app-field
            label="Lowest value"
            class="dense"
            [error]="at('scale.min')"
            [attr.data-at]="q.key + ':scale.min'"
          >
            <input
              appFieldControl
              type="number"
              inputmode="numeric"
              [min]="limits.scaleMinLowest"
              [max]="limits.scaleMinHighest"
              [value]="shown(q.scale.min)"
              (input)="rate({ min: numberOf($event) })"
            />
          </app-field>
          <app-field
            label="Highest value"
            class="dense"
            [error]="at('scale.max')"
            [attr.data-at]="q.key + ':scale.max'"
          >
            <input
              appFieldControl
              type="number"
              inputmode="numeric"
              [max]="limits.scaleMaxHighest"
              [value]="shown(q.scale.max)"
              (input)="rate({ max: numberOf($event) })"
            />
          </app-field>
          <app-field
            label="Step"
            class="dense"
            [error]="at('scale.step')"
            [attr.data-at]="q.key + ':scale.step'"
          >
            <input
              appFieldControl
              type="number"
              inputmode="numeric"
              [min]="limits.scaleStepLowest"
              [value]="shown(q.scale.step)"
              (input)="rate({ step: numberOf($event) })"
            />
          </app-field>
        </div>
        <app-field
          label="Label for the lowest value"
          class="dense"
          [hint]="hints.label"
          [error]="at('scale.minLabel')"
          [attr.data-at]="q.key + ':scale.minLabel'"
        >
          <input
            appFieldControl
            type="text"
            autocomplete="off"
            [value]="q.scale.minLabel ?? ''"
            (input)="rate({ minLabel: valueOf($event) })"
          />
        </app-field>
        <app-field
          label="Label for the highest value"
          class="dense"
          [hint]="hints.label"
          [error]="at('scale.maxLabel')"
          [attr.data-at]="q.key + ':scale.maxLabel'"
        >
          <input
            appFieldControl
            type="text"
            autocomplete="off"
            [value]="q.scale.maxLabel ?? ''"
            (input)="rate({ maxLabel: valueOf($event) })"
          />
        </app-field>
      </div>
    } @else if (q.type === 'MCQ') {
      <div class="settings">
        <app-switch
          class="several"
          label="Allow several choices"
          [checked]="q.allowsMultiple"
          (checkedChange)="allowSeveral($event)"
        />
        <ol class="options">
          @for (option of q.options; track option.key; let o = $index) {
            <li>
              <app-field
                class="dense"
                [label]="'Option ' + (o + 1)"
                [error]="store.messageAt(option.key, 'text')"
                [attr.data-at]="option.key + ':text'"
              >
                <input
                  appFieldControl
                  type="text"
                  autocomplete="off"
                  [value]="option.text"
                  (input)="reword(option, valueOf($event))"
                />
              </app-field>
              <div class="acts">
                <app-move-buttons
                  [name]="'option ' + (o + 1)"
                  [said]="'Option ' + (o + 1)"
                  [position]="o + 1"
                  [count]="q.options.length"
                  (moved)="moveOption(option, $event)"
                />
                <button
                  type="button"
                  class="icon-btn sm bordered remove"
                  title="Remove option"
                  [attr.aria-label]="'Remove option ' + (o + 1)"
                  (click)="removeOption(option, o)"
                >
                  <app-icon name="delete" [size]="16" /><span class="vh">Remove</span>
                </button>
              </div>
            </li>
          }
        </ol>
        <div [attr.data-at]="q.key + ':options'">
          @if (at('options'); as message) {
            <p class="field-error">
              <app-icon name="warning" [size]="16" />
              {{ message }}
            </p>
          }
          <button
            type="button"
            class="btn secondary sm add-option"
            (click)="addOption()"
          >
            <app-icon name="add" [size]="16" />Add option
          </button>
        </div>
      </div>
    }
    <app-picture-editor
      *appCan="'surveyPictures'"
      class="pictures-group"
      kind="QUESTION"
      [surveyId]="surveyId()"
      [itemId]="q.id"
      [item]="'question ' + position() + (q.title.trim() ? ', ' + q.title.trim() : '')"
    />
  `,
})
export class QuestionInspectorComponent {
  readonly question = input.required<DraftQuestion>();
  /** The question's position in its section, counted from 1. */
  readonly position = input.required<number>();

  protected readonly store = inject(SurveyDraftStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = QUESTION_TYPE_LABEL;
  protected readonly displays = RATING_DISPLAYS;
  protected readonly displayLabel = RATING_DISPLAY_LABEL;
  protected readonly displayIcon: Readonly<Record<RatingDisplay, IconName>> = {
    STARS: 'rating',
    NUMERIC: 'questions',
    SLIDER: 'scale-settings',
  };
  /** Whose wording the live preview shows: a reviewer's about someone else, or a person's about themselves. */
  protected readonly viewers: readonly Segment[] = [
    { value: 'peer', label: 'Colleague', icon: 'group-peer' },
    { value: 'self', label: 'Self', icon: 'group-self' },
  ];
  protected readonly viewer = signal<'peer' | 'self'>('peer');
  protected readonly limits = SURVEY_LIMITS;
  protected readonly group = uniqueName('rating-display');
  protected readonly hints = {
    title: `Short name for lists and reports. ${upTo(L.questionTitleMaxLength)}`,
    text: `Asked about the reviewee. ${upTo(L.questionTextMaxLength)}`,
    selfText: 'Optional. Asked in a self-assessment. If blank, the question text is used.',
    category: `Groups questions in reports. ${upTo(L.categoryMaxLength)}`,
    label: `Optional. ${upTo(L.scaleLabelMaxLength)}`,
  };

  private readonly key = computed(() => this.question().key);
  /** The survey once the server has stored it: pictures need it. */
  protected readonly surveyId = computed(() => this.store.server()?.id ?? null);

  /** What is wrong with one field of this question, once it is to be shown. */
  protected at(field: string): string {
    return this.store.messageAt(this.key(), field);
  }

  protected change(change: Parameters<typeof changeQuestion>[1]): void {
    this.store.edit(changeQuestion(this.key(), change));
  }

  protected setType(value: string): void {
    const type = QUESTION_TYPES.find((known) => known === value);
    if (type) {
      this.store.edit(
        changeQuestionType(this.key(), type satisfies QuestionType),
      );
    }
  }

  protected rate(
    change: Partial<RatingScale> & { ratingDisplay?: RatingDisplay },
  ): void {
    this.store.edit(changeRating(this.key(), change));
  }

  protected allowSeveral(allowed: boolean): void {
    this.store.edit(setAllowsMultiple(this.key(), allowed));
  }

  protected addOption(): void {
    const key = newKey();
    this.store.edit(addOption(this.key(), key));
    this.focusOn(`[data-at="${key}:text"] input`);
  }

  protected reword(option: DraftOption, text: string): void {
    this.store.edit(changeOption(option.key, text));
  }

  protected moveOption(option: DraftOption, by: Move): void {
    this.store.edit(moveOption(option.key, by));
  }

  /** Removes an option; focus goes to the option that took its place, or to "Add option". */
  protected removeOption(option: DraftOption, at: number): void {
    this.store.edit(removeOption(option.key));
    this.focusOn(
      `ol.options > li:nth-child(${at + 1}) input, ol.options > li:last-child input, .add-option`,
    );
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** A number field left empty, or holding what is not a number, is no number: the rules say so in words. */
  protected numberOf(event: Event): number {
    return (event.target as HTMLInputElement).valueAsNumber;
  }

  protected shown(value: number): string {
    return Number.isNaN(value) ? '' : String(value);
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }
}
