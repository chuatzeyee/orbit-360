import { CanDirective } from '../../../../shared/ui/can.directive';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { SURVEY_LIMITS } from '@orbit360/contract';
import { DialogComponent, FIELD, IconComponent } from '../../../../shared/ui';
import {
  type Move,
  addSection,
  changeSection,
  moveSection,
  removeSection,
} from '../draft/draft-edits';
import { type DraftSection, newKey } from '../draft/draft-model';
import { STEP_NAME, SURVEY_KEY } from '../draft/draft-rules';
import { PictureEditorComponent } from '../images/picture-editor.component';
import { SurveyImagesStore } from '../images/survey-images.store';
import { MoveButtonsComponent } from '../interim/move-buttons.component';
import { SurveyDraftStore } from '../survey-draft.store';

const figure = (value: number): string => value.toLocaleString('en-GB');

/**
 * Step 2 of the wizard: the sections of the survey as a ruled
 * list, in the order people will meet them. A section's two fields stay open until
 * "Done" is pressed; the order is changed with "Move up" and "Move down"; a section that holds questions is removed only after the
 * person has confirmed. The number beside a section is its position. An open section that the server has stored also shows its pictures,
 * which save at once through their own routes and never with the draft; a new one says to save it first.
 */
@Component({
  selector: 'app-sections-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, DialogComponent, IconComponent, MoveButtonsComponent, PictureEditorComponent, CanDirective],
  // The survey's pictures, read once for every section of this step.
  providers: [SurveyImagesStore],
  styleUrls: ['./step.scss', './sections-step.component.scss'],
  template: `
    <p class="step-count">Step 2 of 4</p>
    <h1 class="title">{{ name }}</h1>
    <p class="lede">Reviewers see the sections in this order.</p>
    <div class="step-body">
      @if (sections().length === 0) {
        <p class="none muted">No sections yet</p>
      }
      <ol class="sections">
        @for (section of sections(); track section.key; let at = $index) {
          <li class="card sec" [class.open]="editing() === section.key" [style.--n]="at">
            <span class="n num" aria-hidden="true">{{ at + 1 }}</span>
            <div class="what">
              @if (editing() === section.key) {
                <app-field
                  label="Section name"
                  [required]="true"
                  [hint]="nameHint"
                  [error]="store.messageAt(section.key, 'name')"
                  [attr.data-at]="section.key + ':name'"
                >
                  <input
                    appFieldControl
                    type="text"
                    autocomplete="off"
                    [value]="section.name"
                    (input)="change(section, { name: valueOf($event) })"
                  />
                </app-field>
                <app-field
                  label="Description"
                  [hint]="descriptionHint"
                  [error]="store.messageAt(section.key, 'description')"
                  [attr.data-at]="section.key + ':description'"
                >
                  <textarea
                    appFieldControl
                    [value]="section.description ?? ''"
                    (input)="change(section, { description: valueOf($event) })"
                  ></textarea>
                </app-field>
                <app-picture-editor
                  *appCan="'surveyPictures'"
                  kind="SECTION"
                  [surveyId]="surveyId()"
                  [itemId]="section.id"
                  [item]="called(section, at)"
                />
              } @else {
                <p class="name item" [class.unnamed]="!section.name.trim()">
                  {{ section.name.trim() || 'No name yet' }}
                </p>
                @if (section.description?.trim(); as description) {
                  <p class="about muted keep-lines">{{ description }}</p>
                }
                <p class="count pill" [class.t-iris]="section.questions.length > 0" [class.t-amber]="section.questions.length === 0">
                  <app-icon [name]="section.questions.length > 0 ? 'questions' : 'warning'" [size]="14" />{{ countOf(section) }}
                </p>
                @for (message of messagesOf(section); track message) {
                  <p class="field-error">
                    <app-icon name="warning" [size]="16" />
                    {{ message }}
                  </p>
                }
              }
            </div>
            <div class="acts">
              <button
                type="button"
                class="btn sm"
                [class.secondary]="editing() !== section.key"
                [class.primary]="editing() === section.key"
                [id]="'item-' + section.key"
                [attr.aria-label]="
                  (editing() === section.key ? 'Close ' : 'Edit ') +
                  called(section, at)
                "
                (click)="toggle(section)"
              >
                <app-icon [name]="editing() === section.key ? 'check' : 'edit'" [size]="16" />{{
                  editing() === section.key ? 'Close' : 'Edit'
                }}
              </button>
              <app-move-buttons
                [name]="called(section, at)"
                [said]="section.name.trim() || 'Section ' + (at + 1)"
                [position]="at + 1"
                [count]="sections().length"
                (moved)="move(section, $event)"
              />
              <button
                type="button"
                class="icon-btn sm bordered remove"
                title="Remove section"
                [attr.aria-label]="'Remove ' + called(section, at)"
                (click)="remove(section)"
              >
                <app-icon name="delete" [size]="16" /><span class="vh">Remove</span>
              </button>
            </div>
          </li>
        }
      </ol>
      @if (store.messageAt(surveyKey, 'sections'); as message) {
        <p class="field-error">
          <app-icon name="warning" [size]="16" />
          {{ message }}
        </p>
      }
      <button type="button" class="add" id="item-survey" (click)="add()">
        <span class="tile t-iris"><app-icon name="add" /></span>
        <span class="add-words">Add section</span>
      </button>
    </div>
    <app-dialog
      [(open)]="asking"
      [heading]="question()"
      confirmLabel="Remove section"
      backLabel="Keep it"
      kind="danger"
      icon="delete"
      tone="rose"
      (confirmed)="confirmRemoval()"
    >
      <p>The saved draft changes when you next save.</p>
    </app-dialog>
  `,
})
export class SectionsStepComponent {
  protected readonly store = inject(SurveyDraftStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly name = STEP_NAME.sections;
  protected readonly surveyKey = SURVEY_KEY;
  protected readonly nameHint = `Up to ${figure(SURVEY_LIMITS.sectionNameMaxLength)} characters.`;
  protected readonly descriptionHint = `Optional. Up to ${figure(SURVEY_LIMITS.sectionDescriptionMaxLength)} characters.`;

  protected readonly sections = computed(() => this.store.draft().sections);
  /** The survey once the server has stored it: pictures need it. */
  protected readonly surveyId = computed(() => this.store.server()?.id ?? null);
  /** The key of the section whose two fields are open; one at a time. */
  protected readonly editing = signal<string | null>(null);

  /** The section waiting on the dialog, and whether the dialog is open. */
  private readonly leaving = signal<DraftSection | null>(null);
  protected readonly asking = signal(false);
  protected readonly question = computed(() => {
    const count = this.leaving()?.questions.length ?? 0;
    return `Remove this section and its ${count} ${count === 1 ? 'question' : 'questions'}?`;
  });

  /** The section as an accessible name says it: "section 2, Working with others". */
  protected called(section: DraftSection, at: number): string {
    const name = section.name.trim();
    return `section ${at + 1}${name ? `, ${name}` : ''}`;
  }

  protected countOf({ questions }: DraftSection): string {
    if (questions.length === 0) {
      return 'No questions yet';
    }
    return `${questions.length} ${questions.length === 1 ? 'question' : 'questions'}`;
  }

  /** What is wrong with a section whose fields are closed, beside it. */
  protected messagesOf(section: DraftSection): string[] {
    return ['name', 'description']
      .map((field) => this.store.messageAt(section.key, field))
      .filter(Boolean);
  }

  protected add(): void {
    const key = newKey();
    this.store.edit(addSection(key));
    this.editing.set(key);
    this.focusOn(`[data-at="${key}:name"] input`);
  }

  protected toggle(section: DraftSection): void {
    const opening = this.editing() !== section.key;
    this.editing.set(opening ? section.key : null);
    if (opening) {
      this.focusOn(`[data-at="${section.key}:name"] input`);
    }
  }

  protected change(
    section: DraftSection,
    change: { name?: string; description?: string },
  ): void {
    this.store.edit(changeSection(section.key, change));
  }

  protected move(section: DraftSection, by: Move): void {
    this.store.edit(moveSection(section.key, by));
  }

  protected remove(section: DraftSection): void {
    if (section.questions.length === 0) {
      this.take(section);
      return;
    }
    this.leaving.set(section);
    this.asking.set(true);
  }

  protected confirmRemoval(): void {
    const section = this.leaving();
    this.asking.set(false);
    if (section) {
      this.take(section);
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  /** Removes a section; focus goes to the section that took its place, or to "Add section". */
  private take(section: DraftSection): void {
    const at = this.sections().findIndex(({ key }) => key === section.key);
    this.store.edit(removeSection(section.key));
    const next = this.sections()[at] ?? this.sections()[at - 1];
    this.focusOn(next ? `[id="item-${next.key}"]` : '#item-survey');
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }
}
