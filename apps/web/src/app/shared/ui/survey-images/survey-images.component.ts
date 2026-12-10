import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SurveyImageForRater } from '@orbit360/contract';

/** How large the pictures are drawn: at the width of their column, or small in the builder. */
export type SurveyImagesSize = 'full' | 'small';

/** What a picture's link adds to its alternative text, for a reader who cannot see it. */
export const OPENS_FULL_SIZE = 'Opens full size in a new tab.';

/**
 * The pictures of one section or one question, as every reader is shown them: each a figure, in the order given, with its
 * alternative text and, where it has one, its caption. A picture opens at full
 * size in a new tab, and its link says so to a screen reader.
 *
 * The file is asked for by the picture's own address, which is served only to
 * a reader with the right to it and changes when the file does. Its width and height keep its shape while it loads, and it
 * loads only when it comes near the screen. Nothing is drawn
 * for an item without pictures.
 */
@Component({
  selector: 'app-survey-images',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './survey-images.component.scss',
  host: { '[class.small]': "size() === 'small'" },
  template: `
    @for (image of images(); track image.id) {
      <figure class="picture">
        <a [href]="image.contentUrl" target="_blank" rel="noopener">
          <img
            [src]="image.contentUrl"
            [alt]="image.altText"
            [attr.width]="image.width"
            [attr.height]="image.height"
            loading="lazy"
            decoding="async"
          />
          <span class="vh"> {{ opens }}</span>
        </a>
        @if (image.caption) {
          <figcaption>{{ image.caption }}</figcaption>
        }
      </figure>
    }
  `,
})
export class SurveyImagesComponent {
  /** The pictures of one item, in the order to show them. */
  readonly images = input<readonly SurveyImageForRater[]>([]);
  readonly size = input<SurveyImagesSize>('full');

  protected readonly opens = OPENS_FULL_SIZE;
}
