import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import type { SurveyImage } from '@orbit360/contract';
import { BusyDirective, FIELD, IconComponent } from '../../../../shared/ui';
import type { Move } from '../draft/draft-edits';
import { MoveButtonsComponent } from '../interim/move-buttons.component';
import type { SurveyMessage } from '../interim/survey-messages';
import {
  NOT_READ,
  PICTURE_ACCEPT,
  earlyRefusalOf,
  readPicture,
  takeFile,
} from './picture-files';
import { PictureAlertComponent } from './picture-alert.component';
import {
  altTextProblem,
  captionProblem,
  countOf,
  valueOf,
} from './picture-text';
import { SurveyImagesStore } from './survey-images.store';

/**
 * One stored picture in the editor: its thumbnail, kept to its shape while
 * it loads; its alternative text and caption, saved with "Save text" through the route
 * and never with the draft; "Replace", which sends a new file at once with the
 * text as stored; "Move up" and "Move down"; and "Remove", which the editor confirms.
 */
@Component({
  selector: 'app-picture-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FIELD,
    IconComponent,
    BusyDirective,
    PictureAlertComponent,
    MoveButtonsComponent,
  ],
  styleUrl: './pictures.scss',
  host: { class: 'picture' },
  template: `
    @let shown = image();
    <img
      class="thumb"
      [src]="shown.contentUrl"
      [attr.width]="shown.width"
      [attr.height]="shown.height"
      loading="lazy"
      [alt]="shown.altText"
    />
    <div class="texts">
      <app-field
        label="Alternative text"
        [required]="true"
        [hint]="countOf(altText())"
        [error]="tried() ? altProblem() : ''"
      >
        <textarea
          appFieldControl
          rows="2"
          class="alt-text"
          [attr.data-picture]="shown.id"
          [value]="altText()"
          (input)="altText.set(valueOf($event))"
        ></textarea>
      </app-field>
      <app-field
        label="Caption"
        [optional]="true"
        [hint]="countOf(caption())"
        [error]="tried() ? captionProblem() : ''"
      >
        <input
          appFieldControl
          type="text"
          autocomplete="off"
          [value]="caption()"
          (input)="caption.set(valueOf($event))"
        />
      </app-field>
      @if (problem(); as message) {
        <app-picture-alert [message]="message" />
      }
      <div class="acts">
        @if (edited()) {
          <button
            type="button"
            class="btn primary sm"
            [appBusy]="busy() === 'TEXT'"
            (click)="save()"
          >
            <app-icon name="save" [size]="16" />Save text
          </button>
        }
        <label
          class="btn secondary sm file-btn"
          [attr.aria-busy]="busy() === 'FILE' ? 'true' : null"
        >
          <input
            type="file"
            class="vh"
            [accept]="accept"
            [disabled]="busy() !== null"
            [attr.aria-label]="'Replace ' + called()"
            (change)="replace($event)"
          /><app-icon name="edit" [size]="16" />Replace
        </label>
        <app-move-buttons
          [name]="called()"
          [said]="'Picture ' + number()"
          [position]="number()"
          [count]="count()"
          (moved)="moved.emit($event)"
        />
        <button
          type="button"
          class="icon-btn sm bordered remove"
          title="Remove picture"
          [attr.aria-label]="'Remove ' + called()"
          (click)="removing.emit()"
        >
          <app-icon name="delete" [size]="16" /><span class="vh">Remove</span>
        </button>
      </div>
    </div>
  `,
})
export class PictureRowComponent {
  readonly image = input.required<SurveyImage>();
  /** Its place among its item's pictures, from 1, and how many there are. */
  readonly number = input.required<number>();
  readonly count = input.required<number>();
  /** The item in an accessible name: "section 2, Working with others". */
  readonly item = input.required<string>();
  readonly moved = output<Move>();
  readonly removing = output<void>();
  /** A change was saved: what the editor announces. */
  readonly saved = output<string>();

  private readonly store = inject(SurveyImagesStore);

  protected readonly accept = PICTURE_ACCEPT;
  protected readonly countOf = countOf;
  protected readonly valueOf = valueOf;

  private readonly storedAlt = computed(() => this.image().altText);
  private readonly storedCaption = computed(() => this.image().caption ?? '');
  /** The text as typed; it follows the stored text whenever that changes. */
  protected readonly altText = linkedSignal({
    source: this.storedAlt,
    computation: (text: string) => text,
  });
  protected readonly caption = linkedSignal({
    source: this.storedCaption,
    computation: (text: string) => text,
  });

  protected readonly busy = signal<'TEXT' | 'FILE' | null>(null);
  protected readonly tried = signal(false);
  protected readonly problem = signal<SurveyMessage | null>(null);

  protected readonly altProblem = computed(() =>
    altTextProblem(this.altText()),
  );
  protected readonly captionProblem = computed(() =>
    captionProblem(this.caption()),
  );
  protected readonly edited = computed(
    () =>
      this.altText().trim() !== this.storedAlt() ||
      this.caption().trim() !== this.storedCaption(),
  );
  protected readonly called = computed(
    () => `picture ${this.number()} of ${this.item()}`,
  );

  /** The route with the new text and no file. */
  protected async save(): Promise<void> {
    this.tried.set(true);
    if (this.altProblem() || this.captionProblem()) return;
    this.busy.set('TEXT');
    const outcome = await this.store.change(this.image(), this.text());
    this.settle(outcome, 'Text saved.');
  }

  /** The route with a new file and the text as stored. */
  protected async replace(event: Event): Promise<void> {
    const file = takeFile(event);
    if (!file) return;
    const refusal = earlyRefusalOf(file);
    if (refusal) {
      this.problem.set(refusal);
      return;
    }
    this.busy.set('FILE');
    const chosen = await readPicture(file).catch(() => null);
    if (!chosen) {
      this.busy.set(null);
      this.problem.set(NOT_READ);
      return;
    }
    const stored = { altText: this.storedAlt(), caption: this.storedCaption() };
    const outcome = await this.store.change(this.image(), stored, chosen.file);
    this.settle(outcome, 'Picture replaced.');
  }

  private text() {
    return { altText: this.altText(), caption: this.caption() };
  }

  private settle(
    outcome: { readonly ok: boolean; readonly message?: SurveyMessage },
    said: string,
  ): void {
    this.busy.set(null);
    this.problem.set(outcome.message ?? null);
    if (outcome.ok) {
      this.tried.set(false);
      this.saved.emit(said);
    }
  }
}
