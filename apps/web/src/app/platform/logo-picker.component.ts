import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  DialogComponent,
  IconComponent,
  SegmentedComponent,
  type Segment,
} from '../shared/ui';
import {
  LOGO_KINDS,
  LOGO_STUDIO,
  WHOLE,
  dataUrlOfPng,
  fillZoom,
  framed,
  logoFileRefusal,
  logoOfPicture,
  mostZoom,
  moved,
  type LogoFrame,
  type OpenPicture,
} from './logo-pick';
import { LOGO_WORDS } from './words';

/** A logo ready to be kept: the PNG the database stores, and the same as an address a page can show. */
export interface PickedLogo {
  readonly base64: string;
  readonly dataUrl: string;
}

/** How far one press of an arrow key moves the picture, of the way from the middle to an edge. */
const KEY_STEP = 0.1;

const SHAPES: readonly Segment[] = [
  { value: 'fit', label: 'Fit' },
  { value: 'fill', label: 'Fill' },
];

/**
 * The organisation's mark as a control: its logo, or its initials until it
 * has one. Pressing it chooses a picture, which opens in a square to be
 * enlarged and moved, and is made small on the device. The picker keeps
 * nothing itself: it hands the finished logo to its page, which decides when
 * it is saved, and shows whatever logo the page gives it back.
 */
@Component({
  selector: 'app-logo-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, IconComponent, SegmentedComponent],
  template: `
    <input
      #file
      type="file"
      hidden
      data-testid="logo-file"
      [accept]="kinds"
      (change)="chosen(file)"
    />
    <button
      type="button"
      class="mark"
      [class.has]="!!logo()"
      [attr.aria-label]="logo() ? 'Change logo' : 'Add a logo'"
      [attr.aria-busy]="busy() ? 'true' : null"
      [disabled]="disabled()"
      data-testid="logo-mark"
      (click)="press(file)"
    >
      @if (logo(); as logo) {
        <img [src]="logo" alt="" />
      } @else {
        <span aria-hidden="true">{{ letters() }}</span>
      }
      @if (!disabled()) {
        <span class="badge" aria-hidden="true"
          ><app-icon [name]="logo() ? 'edit' : 'add'" [size]="14"
        /></span>
      }
    </button>
    <app-dialog
      heading="Logo"
      confirmLabel="Use logo"
      backLabel="Cancel"
      [open]="adjusting()"
      [busy]="working()"
      (openChange)="opened($event)"
      (confirmed)="use()"
    >
      @if (draft(); as picture) {
        <div class="adjust">
          <!-- The square is moved by dragging or by the arrow keys; it is a group with one name, not a button. -->
          <div
            class="stage"
            tabindex="0"
            role="group"
            aria-label="Position"
            data-testid="logo-stage"
            (pointerdown)="grab($event)"
            (pointermove)="drag($event)"
            (pointerup)="drop()"
            (pointercancel)="drop()"
            (keydown)="nudge($event)"
          >
            <canvas
              #canvas
              width="512"
              height="512"
              aria-hidden="true"
            ></canvas>
          </div>
          <label class="zoom">
            <span>Zoom</span>
            <input
              type="range"
              name="logo-zoom"
              min="1"
              step="0.01"
              [max]="most()"
              [value]="frame().zoom"
              (input)="zoomTyped($event)"
            />
          </label>
          <div class="more">
            @if (fill() > 1.02) {
              <app-segmented
                label="Shape"
                [options]="shapes"
                [value]="shape()"
                (valueChange)="shaped($event)"
              />
            }
            <span class="ends">
              <button type="button" class="btn ghost sm" (click)="file.click()">
                Choose another
              </button>
              @if (removable() && logo()) {
                <button
                  type="button"
                  class="btn ghost sm"
                  data-testid="logo-remove"
                  (click)="remove()"
                >
                  Remove
                </button>
              }
            </span>
          </div>
          @if (failed(); as failed) {
            <p class="failed" role="alert">{{ failed }}</p>
          }
        </div>
      }
    </app-dialog>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
      width: var(--logo-mark, 88px);
    }
    .mark {
      position: relative;
      display: grid;
      place-items: center;
      width: var(--logo-mark, 88px);
      height: var(--logo-mark, 88px);
      padding: 0;
      border: 0;
      border-radius: var(--radius-round);
      background: var(--royal-wash);
      color: var(--royal-deep);
      font: 600 1.625rem/1 var(--font-body);
      cursor: pointer;
    }
    .mark:disabled {
      cursor: default;
    }
    .mark.has {
      /* White in the light theme, a light plate in the dark one: a logo of dark ink is seen on both. */
      background:
        linear-gradient(var(--logo-plate, transparent), var(--logo-plate, transparent)),
        var(--paper-raised);
      box-shadow: inset 0 0 0 1px var(--rule);
    }
    .mark img {
      width: 64%;
      height: 64%;
      object-fit: contain;
    }
    .badge {
      position: absolute;
      right: -2px;
      bottom: -2px;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--ink-2);
      box-shadow: 0 0 0 1px var(--rule-2);
    }
    .adjust {
      display: grid;
      gap: var(--space-4);
      justify-items: center;
      margin-top: var(--space-5);
    }
    .stage {
      width: min(256px, 100%);
      aspect-ratio: 1;
      border-radius: var(--radius-control);
      background:
        linear-gradient(var(--logo-plate, transparent), var(--logo-plate, transparent)),
        var(--paper-sunk);
      box-shadow: inset 0 0 0 1px var(--rule-2);
      overflow: hidden;
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .stage:active {
      cursor: grabbing;
    }
    .stage:focus-visible {
      outline: 2px solid var(--royal);
      outline-offset: 3px;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .zoom {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-3);
      width: min(320px, 100%);
      color: var(--ink-2);
      font: 600 0.8125rem/1 var(--font-body);
    }
    .zoom input {
      width: 100%;
      min-height: 44px;
      margin: 0;
      accent-color: var(--royal);
      border-radius: var(--radius-control);
      cursor: pointer;
    }
    .more {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2) var(--space-4);
      width: 100%;
    }
    .ends {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-1);
    }
    .ends .btn {
      min-height: 44px;
    }
    .failed {
      margin: 0;
      color: var(--rose-deep);
      font: var(--type-small);
      text-align: center;
    }
  `,
})
export class LogoPickerComponent {
  private readonly studio = inject(LOGO_STUDIO);

  /** The initials shown until there is a logo. */
  readonly letters = input('');
  /** The logo to show, as its page holds it. */
  readonly logo = input<string | null>(null);
  readonly disabled = input(false);
  /** The page is saving the logo. */
  readonly busy = input(false);
  /** True where the logo can be taken away again here. */
  readonly removable = input(false);

  /** The finished logo, or `null` once it is taken away. */
  readonly picked = output<PickedLogo | null>();
  /** Why a file was not taken, in a sentence; empty once one is. */
  readonly refused = output<string>();

  protected readonly kinds = LOGO_KINDS.join(',');
  protected readonly shapes = SHAPES;

  /** The picture in the square, and how it sits there. */
  protected readonly draft = signal<OpenPicture | null>(null);
  protected readonly frame = signal<LogoFrame>(WHOLE);
  protected readonly adjusting = signal(false);
  protected readonly working = signal(false);
  protected readonly failed = signal('');
  /** The picture last used and how it sat, so that it can be framed again or gone back to. */
  private used: {
    readonly picture: OpenPicture;
    readonly frame: LogoFrame;
  } | null = null;
  private held: { readonly x: number; readonly y: number } | null = null;

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly fill = computed(() => {
    const picture = this.draft();
    return picture ? fillZoom(picture.width, picture.height) : 1;
  });
  protected readonly most = computed(() => {
    const picture = this.draft();
    return picture ? mostZoom(picture.width, picture.height) : 1;
  });
  /** Which of the two shapes the frame is, where it is exactly one of them. */
  protected readonly shape = computed(() => {
    const zoom = this.frame().zoom;
    return zoom <= 1.001
      ? 'fit'
      : Math.abs(zoom - this.fill()) < 0.005
        ? 'fill'
        : '';
  });

  constructor() {
    effect(() => {
      const canvas = this.canvas()?.nativeElement;
      const picture = this.draft();
      const frame = this.frame();
      if (canvas && picture) {
        try {
          this.studio.paint(canvas, picture, frame);
        } catch {
          // A browser that cannot draw says so when the logo is made.
        }
      }
    });
    inject(DestroyRef).onDestroy(() => {
      const draft = this.draft();
      if (draft && draft !== this.used?.picture) {
        draft.close();
      }
      this.used?.picture.close();
    });
  }

  /** The mark is pressed: the picture already chosen is framed again; with none, one is chosen. */
  protected press(file: HTMLInputElement): void {
    if (this.used && this.logo()) {
      this.show(this.used.picture, this.used.frame);
      return;
    }
    file.click();
  }

  protected async chosen(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const refusal = logoFileRefusal(file);
    if (refusal) {
      this.say(LOGO_WORDS[refusal]);
      return;
    }
    let picture: OpenPicture;
    try {
      picture = await this.studio.open(file);
    } catch {
      this.say(LOGO_WORDS.UNREADABLE);
      return;
    }
    this.say('');
    this.show(picture, WHOLE);
  }

  /** Says why a file was not taken: beside the mark, or in the square where one is open. */
  private say(words: string): void {
    if (this.adjusting()) {
      this.failed.set(words);
    } else {
      this.refused.emit(words);
    }
  }

  private show(picture: OpenPicture, frame: LogoFrame): void {
    this.discard(picture);
    this.draft.set(picture);
    this.frame.set(framed(frame, picture.width, picture.height));
    this.failed.set('');
    this.adjusting.set(true);
  }

  /** Lets go of the picture in the square, unless it is the one in use or the one coming. */
  private discard(coming: OpenPicture | null): void {
    const draft = this.draft();
    if (draft && draft !== coming && draft !== this.used?.picture) {
      draft.close();
    }
  }

  /** The dialog opened or closed itself: closed without a logo made, the square is put away. */
  protected opened(open: boolean): void {
    if (open || !this.adjusting()) {
      return;
    }
    this.adjusting.set(false);
    this.discard(null);
    this.draft.set(null);
    this.held = null;
  }

  protected zoomTyped(event: Event): void {
    this.reframe({
      ...this.frame(),
      zoom: Number((event.target as HTMLInputElement).value),
    });
  }

  protected shaped(shape: string | undefined): void {
    this.reframe({ zoom: shape === 'fill' ? this.fill() : 1, x: 0, y: 0 });
  }

  private reframe(frame: LogoFrame): void {
    const picture = this.draft();
    if (picture) {
      this.frame.set(framed(frame, picture.width, picture.height));
    }
  }

  protected grab(event: PointerEvent): void {
    this.held = { x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected drag(event: PointerEvent): void {
    const picture = this.draft();
    const side = (event.currentTarget as HTMLElement).clientWidth;
    if (!this.held || !picture || side < 1) {
      return;
    }
    const by = {
      x: event.clientX - this.held.x,
      y: event.clientY - this.held.y,
    };
    this.held = { x: event.clientX, y: event.clientY };
    this.frame.set(
      moved(this.frame(), by, picture.width, picture.height, side),
    );
  }

  protected drop(): void {
    this.held = null;
  }

  protected nudge(event: KeyboardEvent): void {
    const steps: Readonly<Record<string, readonly [number, number]>> = {
      ArrowLeft: [-KEY_STEP, 0],
      ArrowRight: [KEY_STEP, 0],
      ArrowUp: [0, -KEY_STEP],
      ArrowDown: [0, KEY_STEP],
    };
    const step = steps[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const frame = this.frame();
    this.reframe({ ...frame, x: frame.x + step[0], y: frame.y + step[1] });
  }

  /** Makes the logo of the square as it stands, and hands it to the page. */
  protected async use(): Promise<void> {
    const picture = this.draft();
    if (!picture || this.working()) {
      return;
    }
    const frame = this.frame();
    this.working.set(true);
    this.failed.set('');
    const made = await logoOfPicture(this.studio, picture, frame);
    this.working.set(false);
    if (!made) {
      this.failed.set(LOGO_WORDS.NOT_MADE);
      return;
    }
    if (this.used && this.used.picture !== picture) {
      this.used.picture.close();
    }
    this.used = { picture, frame };
    this.adjusting.set(false);
    this.draft.set(null);
    this.refused.emit('');
    this.picked.emit({
      base64: made.base64,
      dataUrl: dataUrlOfPng(made.base64),
    });
  }

  protected remove(): void {
    this.discard(null);
    this.used?.picture.close();
    this.used = null;
    this.adjusting.set(false);
    this.draft.set(null);
    this.picked.emit(null);
  }
}
