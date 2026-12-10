import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The few glyphs only the builder draws. Lucide's (ISC licence), as the product's own sprite is. */
export type GlyphName =
  | 'undo'
  | 'redo'
  | 'palette'
  | 'line'
  | 'space'
  | 'minus';

@Component({
  selector: 'app-glyph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
      [attr.width]="size()"
      [attr.height]="size()"
    >
      @switch (name()) {
        @case ('undo') {
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        }
        @case ('redo') {
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        }
        @case ('palette') {
          <path
            d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"
          />
          <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
          <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
          <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
          <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
        }
        @case ('line') {
          <path d="M4 12h16" />
        }
        @case ('minus') {
          <path d="M5 12h14" />
        }
        @case ('space') {
          <path d="M12 16v6" />
          <path d="M12 2v6" />
          <path d="M4 12H2" />
          <path d="M10 12H8" />
          <path d="M16 12h-2" />
          <path d="M22 12h-2" />
          <path d="m9 19 3 3 3-3" />
          <path d="m9 5 3-3 3 3" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
  `,
})
export class GlyphComponent {
  readonly name = input.required<GlyphName>();
  readonly size = input(18);
}
