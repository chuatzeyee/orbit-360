import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { PAGE_HEADER } from '../page/page-header.component';
import { GalleryActionsComponent } from './gallery-actions.component';
import { GalleryChartsComponent } from './gallery-charts.component';
import { GalleryDarkComponent } from './gallery-dark.component';
import { GalleryDataComponent } from './gallery-data.component';
import { GalleryFieldsComponent } from './gallery-fields.component';
import { GalleryFoundationsComponent } from './gallery-foundations.component';
import { GalleryGraphicsComponent } from './gallery-graphics.component';
import { GalleryMarksComponent } from './gallery-marks.component';
import { GalleryOverlaysComponent } from './gallery-overlays.component';
import { GalleryRatingsComponent } from './gallery-ratings.component';
import { GallerySurfacesComponent } from './gallery-surfaces.component';

/**
 * The component gallery, at /dev/components: the living style guide and the visual
 * regression page. Tokens with measured contrast, type,
 * every icon, every shared component in every state that persists, every chart with
 * sample data, the rating inputs and the matrix, the graphic set, and a dark panel
 * beside the light page. It exists in development builds only, is in no navigation and
 * is not exported from the library.
 *
 * Hover, focus and pressed states are not faked here; the browser check produces them
 * with a real pointer and a real keyboard (`gallery.check.mjs`).
 */
@Component({
  selector: 'app-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    PAGE_HEADER,
    GalleryFoundationsComponent,
    GalleryActionsComponent,
    GalleryMarksComponent,
    GalleryFieldsComponent,
    GalleryRatingsComponent,
    GallerySurfacesComponent,
    GalleryChartsComponent,
    GalleryGraphicsComponent,
    GalleryDataComponent,
    GalleryOverlaysComponent,
    GalleryDarkComponent,
  ],
  host: { class: 'gallery' },
  templateUrl: './gallery.component.html',
  styleUrl: './gallery.component.scss',
})
export class GalleryComponent {
  protected readonly parts = [
    { id: 'g-colour', word: 'Tokens', icon: 'gauge' },
    { id: 'g-icons', word: 'Icons', icon: 'sections' },
    { id: 'g-buttons', word: 'Buttons', icon: 'activate' },
    { id: 'g-chips', word: 'Chips', icon: 'flag' },
    { id: 'g-input', word: 'Fields', icon: 'text-answer' },
    { id: 'g-scale', word: 'Ratings', icon: 'rating' },
    { id: 'g-cards', word: 'Cards', icon: 'dashboard' },
    { id: 'g-dots', word: 'Charts', icon: 'chart' },
    { id: 'g-graphics', word: 'Graphics', icon: 'cycle' },
    { id: 'g-table', word: 'Tables', icon: 'table' },
    { id: 'g-dialog', word: 'Overlays', icon: 'panel' },
    { id: 'g-dark', word: 'Dark', icon: 'theme-dark' },
  ] as const;
}
