import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { SurveyImage, SurveyImageTarget } from '@orbit360/contract';
import { BusyDirective, FIELD, IconComponent } from '../../../../shared/ui';
import type { SurveyMessage } from '../interim/survey-messages';
import {
  type ChosenPicture,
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
 * "Add picture": a native file field that looks
 * like a secondary button. A chosen file is checked here first for its type and size,
 * so that a long upload is not made only to be refused; then it is shown
 * with a field for its alternative text, which is asked for before anything is sent. "Add picture" sends it through the route at once.
 */
@Component({
  selector: 'app-picture-adder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent, BusyDirective, PictureAlertComponent],
  styleUrl: './pictures.scss',
  host: { class: 'adder' },
  template: `
    @if (chosen(); as picture) {
      <div class="picture new">
        <img
          class="thumb"
          [src]="picture.preview"
          [alt]="'Preview of ' + picture.name"
        />
        <div class="texts">
          <p class="small file-name">{{ picture.name }}</p>
          <app-field
            label="Alternative text"
            [required]="true"
            [hint]="countOf(altText())"
            [error]="tried() ? altProblem() : ''"
          >
            <textarea
              appFieldControl
              rows="2"
              class="new-alt"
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
            <button
              type="button"
              class="btn primary sm"
              [appBusy]="busy()"
              (click)="send()"
            >
              <app-icon name="add" [size]="16" />Add picture
            </button>
            <button type="button" class="btn secondary sm" (click)="cancel()">
              Cancel
            </button>
          </div>
        </div>
      </div>
    } @else {
      @if (problem(); as message) {
        <app-picture-alert [message]="message" />
      }
      <label class="btn secondary sm file-btn">
        <input
          type="file"
          class="vh picker"
          [accept]="accept"
          [attr.aria-label]="'Add picture to ' + item()"
          (change)="choose($event)"
        /><app-icon name="add" [size]="16" />Add picture
      </label>
      <p class="small muted">PNG, JPEG, GIF or WebP, up to 5 MB</p>
      <!-- The demonstration keeps pictures in this page's memory only. -->
      <p class="small muted">
        In this demonstration pictures last until the page is reloaded
      </p>
    }
  `,
})
export class PictureAdderComponent {
  readonly target = input.required<SurveyImageTarget>();
  /** The item in an accessible name: "section 2, Working with others". */
  readonly item = input.required<string>();
  readonly added = output<SurveyImage>();

  private readonly store = inject(SurveyImagesStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly accept = PICTURE_ACCEPT;
  protected readonly countOf = countOf;
  protected readonly valueOf = valueOf;

  protected readonly chosen = signal<ChosenPicture | null>(null);
  protected readonly altText = signal('');
  protected readonly caption = signal('');
  protected readonly busy = signal(false);
  protected readonly tried = signal(false);
  protected readonly problem = signal<SurveyMessage | null>(null);

  protected readonly altProblem = computed(() =>
    altTextProblem(this.altText()),
  );
  protected readonly captionProblem = computed(() =>
    captionProblem(this.caption()),
  );

  /** Checks and reads the chosen file, then asks for its alternative text. */
  protected async choose(event: Event): Promise<void> {
    const file = takeFile(event);
    if (!file) return;
    const refusal = earlyRefusalOf(file);
    this.problem.set(refusal);
    if (refusal) return;
    const chosen = await readPicture(file).catch(() => null);
    if (!chosen) {
      this.problem.set(NOT_READ);
      return;
    }
    this.chosen.set(chosen);
    this.focusOn('.new-alt');
  }

  /** The route, once the alternative text is given. */
  protected async send(): Promise<void> {
    const chosen = this.chosen();
    this.tried.set(true);
    if (!chosen || this.altProblem() || this.captionProblem()) return;
    this.busy.set(true);
    const outcome = await this.store.add(
      this.target(),
      { altText: this.altText(), caption: this.caption() },
      chosen.file,
    );
    this.busy.set(false);
    if (!outcome.ok) {
      this.problem.set(outcome.message);
      return;
    }
    this.reset();
    this.added.emit(outcome.value);
  }

  protected cancel(): void {
    this.reset();
    this.focusOn('.picker');
  }

  private reset(): void {
    this.chosen.set(null);
    this.altText.set('');
    this.caption.set('');
    this.tried.set(false);
    this.problem.set(null);
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }
}
