import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';

const HOVER_DELAY_MS = 400;

/**
 * The name of an icon-only button, or the full text of something shortened. It appears after 400 ms of hover and at once on focus, stays while the
 * pointer is on it, and closes on Escape without moving focus. It takes text only, and
 * while it is showing it follows that text: the name of a button that has just been
 * pressed may have changed.
 *
 * The bubble is a child of its host, placed by the shared styles, so the pointer is
 * still on the host while it is on the bubble.
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    class: 'tip-host',
    '(mouseenter)': 'pointerEntered()',
    '(mouseleave)': 'pointerLeft()',
    '(focus)': 'focused()',
    '(blur)': 'blurred()',
  },
})
export class TooltipDirective {
  readonly appTooltip = input.required<string>();

  private readonly document = inject(DOCUMENT);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private bubble: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private hovering = false;
  private hasFocus = false;

  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    // The key is used up here, so that it does not also close a dialog behind.
    event.preventDefault();
    this.hide();
  };

  constructor() {
    effect(() => {
      const text = this.appTooltip();
      if (!this.bubble) return;
      if (text) this.write(this.bubble, text);
      else this.hide();
    });
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected pointerEntered(): void {
    this.hovering = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.show(), HOVER_DELAY_MS);
  }

  protected pointerLeft(): void {
    this.hovering = false;
    clearTimeout(this.timer);
    if (!this.hasFocus) this.hide();
  }

  protected focused(): void {
    this.hasFocus = true;
    this.show();
  }

  protected blurred(): void {
    this.hasFocus = false;
    if (!this.hovering) this.hide();
  }

  private show(): void {
    const text = this.appTooltip();
    if (this.bubble || !text) return;
    const bubble = this.document.createElement('span');
    bubble.className = 'tip';
    bubble.setAttribute('role', 'tooltip');
    this.host.appendChild(bubble);
    this.bubble = bubble;
    this.write(bubble, text);
    this.document.addEventListener('keydown', this.onKeydown, { capture: true });
  }

  private hide(): void {
    clearTimeout(this.timer);
    this.bubble?.remove();
    this.bubble = null;
    this.document.removeEventListener('keydown', this.onKeydown, { capture: true });
  }

  /** Its words, and its place: a bubble centred under a control at the edge of the window is moved to stay inside. */
  private write(bubble: HTMLElement, text: string): void {
    bubble.textContent = text;
    bubble.classList.remove('start', 'end');
    const { left, right } = bubble.getBoundingClientRect();
    const width = this.document.documentElement.clientWidth;
    if (left < 0) bubble.classList.add('start');
    else if (width > 0 && right > width) bubble.classList.add('end');
  }
}
