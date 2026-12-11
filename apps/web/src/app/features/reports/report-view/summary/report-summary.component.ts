import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { SUMMARY_WORDS, reportSummary } from './report-summary';

/**
 * The summary of a report: the overall figure, a figure a section, who responded and
 * the strengths and areas to grow, each as the server sent it. It is what a report
 * page shows; the whole report is opened from the page's one action. A group that is
 * not shown is said to be so in words and hatching, and never with a number.
 */
@Component({
  selector: 'app-report-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  templateUrl: './report-summary.component.html',
  styleUrl: './report-summary.component.scss',
})
export class ReportSummaryComponent {
  readonly report = input.required<RateeReportDetail>();

  protected readonly words = SUMMARY_WORDS;
  protected readonly summary = computed(() => reportSummary(this.report()));
  protected readonly ids = {
    overall: uniqueName('summary-overall'),
    who: uniqueName('summary-who'),
    sections: uniqueName('summary-sections'),
    strengths: uniqueName('summary-strengths'),
    areas: uniqueName('summary-areas'),
    nothing: uniqueName('summary-nothing'),
  };
}
