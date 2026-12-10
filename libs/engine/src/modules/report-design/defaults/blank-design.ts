import type { ReportDesign } from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';
import { dataOf } from '../migrate/layout-definition';
import { at, deepFreeze, pageOf } from './make';
import { ORBIT_THEME } from './theme-presets';

/**
 * The blank design: one page with a title, and a last page with the account
 * of how anonymity works, which every report holds. It can be published as
 * it is.
 */
export const BLANK_REPORT_DESIGN: ReportDesign = deepFreeze({
  schemaVersion: 2,
  data: { ...dataOf(STANDARD_REPORT_TEMPLATE_DEFINITION), copyrightLine: null },
  theme: ORBIT_THEME,
  motion: { pace: 'REGULAR', dwellMs: 6000 },
  pages: [
    pageOf('first', 'First page', 'PAPER', [
      {
        ...at('first-title', 1, 12, 'WORDS', 1),
        kind: 'HEADING',
        text: '{RATEE_NAME}',
        level: 'TITLE',
        size: 'XL',
      },
    ]),
    pageOf('anonymity', 'How anonymity works', 'PAPER', [
      {
        ...at('anonymity-title', 1, 12, 'WORDS', 1),
        kind: 'HEADING',
        text: 'How anonymity works',
        level: 'TITLE',
        size: 'L',
      },
      {
        ...at('anonymity-account', 1, 12, 'RISE', 2),
        kind: 'ANONYMITY',
        variant: 'ACCOUNT',
      },
    ]),
  ],
});
