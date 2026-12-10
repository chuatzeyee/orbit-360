import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { RATING_HOST, RatingInput } from './rating-input';

// The keys with which the platform moves a range input.
const RANGE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/**
 * A rating shown as a slider, for a scale with too many steps for buttons. A native
 * range input always holds a number, so the component keeps the answer itself: it is
 * nothing until the first key press or pointer press, which records a value even at the
 * lowest end. Focus that only passes through records none.
 *
 * A press is one of the primary button, or of a finger, that begins on the slider. It is
 * recorded as the thumb moves and when the press is lifted, never when it lands: the
 * thumb has not moved yet. On a touch screen the browser moves the thumb to where a
 * finger lands and may then give the touch to the page as a scroll. It says so by
 * cancelling the pointer, and the answer held before the finger landed is put back, so
 * a form that saves on change should wait for the value to settle.
 */
@Component({
  selector: 'app-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { ...RATING_HOST, '[class.unanswered]': 'value() === null' },
  template: `
    <div class="rating-slider">
      <input
        type="range"
        step="1"
        [id]="fieldId()"
        [min]="min()"
        [max]="max()"
        [value]="value() ?? min()"
        [disabled]="readonly()"
        [attr.aria-label]="label()"
        [attr.aria-valuetext]="said()"
        [attr.aria-describedby]="captionId"
        [attr.aria-invalid]="missing() ? 'true' : null"
        [style.--v]="share()"
        (input)="take($event)"
        (pointerdown)="landed($event)"
        (pointerup)="lifted($event)"
        (pointercancel)="cancelled($event)"
        (pointerleave)="left()"
        (keydown)="keyed($event)"
      />
      <span class="slider-figure" aria-hidden="true">{{ value() }}</span>
      @if (minLabel() || maxLabel()) {
        <p class="slider-ends">
          <span>{{ minLabel() }}</span>
          <span>{{ maxLabel() }}</span>
        </p>
      }
    </div>
    <p class="cap" [class.empty]="value() === null && !missing()" [id]="captionId">
      @if (missing()) {
        <app-icon name="warning" [size]="16" />
      }
      {{ caption() }}
    </p>
  `,
})
export class SliderComponent extends RatingInput {
  /** What the two ends of the scale mean, from the scale's own end labels. */
  readonly minLabel = input('');
  readonly maxLabel = input('');

  /** How far along the track the value stands, from 0 to 100. */
  protected readonly share = computed(() => {
    const span = this.max() - this.min();
    return span > 0 ? (((this.value() ?? this.min()) - this.min()) / span) * 100 : 0;
  });

  /** The press in progress, with the answer held when it began; nothing between presses. */
  private press: { readonly held: number | null } | null = null;

  /** Records where the thumb stands. */
  protected take(event: Event): void {
    if (!this.readonly()) this.value.set(Number((event.target as HTMLInputElement).value));
  }

  protected landed(event: PointerEvent): void {
    this.press = event.button === 0 ? { held: this.value() } : null;
  }

  /** The end of a press that may not have moved the thumb: at the lowest end it is still an answer. */
  protected lifted(event: PointerEvent): void {
    if (this.press) this.take(event);
    this.press = null;
  }

  /** The browser took the press for a scroll of the page: the answer held before it is put back. */
  protected cancelled(event: PointerEvent): void {
    if (!this.press) return;
    this.value.set(this.press.held);
    (event.target as HTMLInputElement).value = String(this.press.held ?? this.min());
    this.press = null;
  }

  /** A mouse that leaves the slider has given the press up; a finger is held to it until it is lifted. */
  protected left(): void {
    this.press = null;
  }

  protected keyed(event: KeyboardEvent): void {
    if (RANGE_KEYS.has(event.key)) this.take(event);
  }
}
