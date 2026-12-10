import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import type {
  SurveyId,
  SurveyImage,
  SurveyImageTarget,
  SurveyImageTargetKind,
} from '@orbit360/contract';
import {
  CalloutComponent,
  DialogComponent,
  IconComponent,
} from '../../../../shared/ui';
import type { Move } from '../draft/draft-edits';
import type { SurveyMessage } from '../interim/survey-messages';
import { PictureAdderComponent } from './picture-adder.component';
import { PictureAlertComponent } from './picture-alert.component';
import { PictureRowComponent } from './picture-row.component';
import { SurveyImagesStore } from './survey-images.store';

const KIND_WORD: Readonly<Record<SurveyImageTargetKind, string>> = {
  SECTION: 'section',
  QUESTION: 'question',
};

/**
 * The pictures of one section or one question in the builder and in the read-only
 * overview: each stored picture in its order, then "Add picture". Pictures
 * are attached by the item's permanent identifier, so an item the server
 * has not stored yet offers no way to add one, and says why. Every change
 * is saved at once through the picture routes, whatever the survey's state.
 *
 * The host provides `SurveyImagesStore`; every editor of a screen shares it, so the
 * survey's pictures are read once.
 */
@Component({
  selector: 'app-picture-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CalloutComponent,
    DialogComponent,
    IconComponent,
    PictureAdderComponent,
    PictureAlertComponent,
    PictureRowComponent,
  ],
  styleUrl: './pictures.scss',
  host: { class: 'pictures' },
  template: `
    <p class="pictures-head overline">
      <app-icon name="preview" [size]="14" />Pictures
    </p>
    @if (target(); as target) {
      @switch (store.loadState()) {
        @case ('FAILED') {
          <div class="alert" role="alert">
            <app-icon name="warning" />
            <div>
              <p class="alert-title">The pictures could not be loaded.</p>
              <button
                type="button"
                class="btn secondary sm"
                (click)="store.reload()"
              >
                Try again
              </button>
            </div>
          </div>
        }
        @case ('READY') {
          @if (images().length > 0) {
            <ol class="picture-list" role="list">
              @for (image of images(); track image.id; let at = $index) {
                <li>
                  <app-picture-row
                    [image]="image"
                    [number]="at + 1"
                    [count]="images().length"
                    [item]="item()"
                    (moved)="move(image, $event)"
                    (removing)="ask(image)"
                    (saved)="announce($event)"
                  />
                </li>
              }
            </ol>
          }
          @if (problem(); as message) {
            <app-picture-alert [message]="message" />
          }
          <app-picture-adder
            [target]="target"
            [item]="item()"
            (added)="added($event)"
          />
        }
        @default {
          <p class="small muted">Loading pictures</p>
        }
      }
    } @else {
      <app-callout
        >Save the {{ kindWord() }} first to add pictures.</app-callout
      >
    }
    <span class="vh" role="status">{{ announced() }}</span>
    <!-- Drawn once a removal is first asked for, so that a screen of many editors holds no idle dialogs. -->
    @if (leaving()) {
      <app-dialog
        [(open)]="asking"
        heading="Remove this picture?"
        confirmLabel="Remove picture"
        backLabel="Keep it"
        kind="danger"
        icon="delete"
        tone="rose"
        [busy]="removing()"
        (confirmed)="remove()"
      >
        <p>It is removed at once, from every view of the survey.</p>
        @if (removalProblem(); as message) {
          <app-picture-alert [message]="message" />
        }
      </app-dialog>
    }
  `,
})
export class PictureEditorComponent {
  /** The survey, once the server has stored it. */
  readonly surveyId = input.required<SurveyId | null>();
  readonly kind = input.required<SurveyImageTargetKind>();
  /** The item's permanent identifier; none while it has not been saved. */
  readonly itemId = input.required<string | null | undefined>();
  /** The item in an accessible name: "section 2, Working with others". */
  readonly item = input.required<string>();

  protected readonly store = inject(SurveyImagesStore);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly kindWord = computed(() => KIND_WORD[this.kind()]);
  protected readonly target = computed<SurveyImageTarget | null>(() => {
    const id = this.itemId();
    if (!id || !this.surveyId()) return null;
    return { kind: this.kind(), id } as SurveyImageTarget;
  });
  protected readonly images = computed(() => {
    const target = this.target();
    return target ? this.store.imagesOf(target) : [];
  });

  protected readonly announced = signal('');
  protected readonly problem = signal<SurveyMessage | null>(null);
  protected readonly asking = signal(false);
  protected readonly removing = signal(false);
  protected readonly removalProblem = signal<SurveyMessage | null>(null);
  protected readonly leaving = signal<SurveyImage | null>(null);

  constructor() {
    effect(() => {
      // Only an item the server knows can hold pictures: nothing is read before.
      const surveyId = this.surveyId();
      if (surveyId && this.target()) this.store.open(surveyId);
    });
  }

  protected announce(words: string): void {
    this.announced.set(words);
  }

  /** A new picture: announced, and its alternative text takes focus. */
  protected added(image: SurveyImage): void {
    this.problem.set(null);
    this.announce('Picture added.');
    this.focusOn(`textarea[data-picture="${image.id}"]`);
  }

  protected async move(image: SurveyImage, by: Move): Promise<void> {
    const outcome = await this.store.move(image, by);
    this.problem.set(outcome.ok ? null : outcome.message);
  }

  protected ask(image: SurveyImage): void {
    this.removalProblem.set(null);
    this.leaving.set(image);
    this.asking.set(true);
  }

  /** Removes the picture; focus goes to the one that took its place, or to "Add picture". */
  protected async remove(): Promise<void> {
    const image = this.leaving();
    if (!image) return;
    const at = this.images().findIndex(({ id }) => id === image.id);
    this.removing.set(true);
    const outcome = await this.store.remove(image);
    this.removing.set(false);
    // The dialog stays open on a refusal and says why inside (the shared dialog's way).
    this.removalProblem.set(outcome.ok ? null : outcome.message);
    if (!outcome.ok) return;
    this.asking.set(false);
    this.leaving.set(null);
    this.problem.set(null);
    this.announce('Picture removed.');
    const next = this.images()[at] ?? this.images()[at - 1];
    this.focusOn(next ? `textarea[data-picture="${next.id}"]` : 'input.picker');
  }

  private focusOn(selector: string): void {
    afterNextRender(
      () => this.host.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }
}
