// For development builds only: the report view over the invented reports the specs
// use, one an address, so the shapes a seeded cycle does not hold (a long name, one
// section, eight sections, no comments, nothing to show) can be looked at in a
// browser. The route that loads it is removed from an optimised build.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { NEUE_REPORTS } from '../../neue-view/testing/neue-reports';
import { ReportViewComponent } from '../../report-view/report-view.component';

@Component({
  selector: 'app-report-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReportViewComponent],
  template: `
    @if (report(); as shown) {
      <app-report-view [report]="shown" />
    } @else {
      <ul>
        @for (name of names; track name) {
          <li>
            <a [href]="'dev/reports/' + name">{{ name }}</a>
          </li>
        }
      </ul>
    }
  `,
})
export class ReportGalleryComponent {
  /** The name of the report, from the address. */
  readonly state = input<string>();

  protected readonly names = Object.keys(NEUE_REPORTS);
  protected readonly report = computed(() => {
    const state = this.state();
    return state && Object.hasOwn(NEUE_REPORTS, state)
      ? NEUE_REPORTS[state as keyof typeof NEUE_REPORTS]
      : null;
  });
}
