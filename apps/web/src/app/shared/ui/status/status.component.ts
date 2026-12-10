import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';

/** The four shapes of a status, and plain text for a record that is archived. */
export type StatusShape = 'hollow' | 'half' | 'filled' | 'alert' | 'plain';

/** The hues a status pill takes: wash behind, deep for the icon and the word. */
export type Tone =
  | 'royal'
  | 'lavender'
  | 'iris'
  | 'orchid'
  | 'rose'
  | 'coral'
  | 'amber'
  | 'emerald'
  | 'slate';

/**
 * The named statuses of the product. A kind fixes
 * the hue and the icon, so that "Draft" and "Not started", which share a shape, still
 * read apart. `live` is Active: a pulsing dot in place of an icon.
 */
export type StatusKind =
  | 'draft'
  | 'active'
  | 'closed'
  | 'computed'
  | 'computing'
  | 'released'
  | 'published'
  | 'not-started'
  | 'in-progress'
  | 'submitted'
  | 'below-minimum'
  | 'failed'
  | 'archived';

interface Look {
  readonly tone: Tone;
  readonly icon: IconName | 'live' | null;
}

const BY_SHAPE: Record<StatusShape, Look> = {
  hollow: { tone: 'slate', icon: 'not-started' },
  half: { tone: 'amber', icon: 'in-progress' },
  filled: { tone: 'emerald', icon: 'submitted' },
  alert: { tone: 'rose', icon: 'warning' },
  plain: { tone: 'slate', icon: null },
};

export const STATUS_LOOK: Record<StatusKind, Look> = {
  draft: { tone: 'slate', icon: 'edit' },
  active: { tone: 'royal', icon: 'live' },
  closed: { tone: 'amber', icon: 'closed' },
  computed: { tone: 'iris', icon: 'computed' },
  computing: { tone: 'iris', icon: 'saving' },
  released: { tone: 'emerald', icon: 'released' },
  published: { tone: 'emerald', icon: 'released' },
  'not-started': { tone: 'rose', icon: 'not-started' },
  'in-progress': { tone: 'amber', icon: 'in-progress' },
  submitted: { tone: 'emerald', icon: 'submitted' },
  'below-minimum': { tone: 'rose', icon: 'withheld' },
  failed: { tone: 'rose', icon: 'failed' },
  archived: { tone: 'slate', icon: 'archive' },
};

/**
 * A status as a pill: a wash, an icon and a word, never colour alone. The
 * word is the content. `shape` keeps the first build's mapping; `kind` names the status
 * outright and wins over `shape` for the hue and the icon.
 */
@Component({
  selector: 'app-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'state',
    '[style.--tw]': "'var(--' + look().tone + '-wash)'",
    '[style.--td]': "'var(--' + look().tone + '-deep)'",
    '[class.good]': "shape() === 'filled'",
    '[class.bad]': "shape() === 'alert'",
    '[class.plain]': "shape() === 'plain'",
    '[class.lg]': 'large()',
  },
  template: `@if (look().icon === 'live') {
      <span class="live" aria-hidden="true"></span>
    } @else if (icon(); as name) {
      <app-icon [name]="name" [size]="14" />
    }
    <ng-content />`,
})
export class StatusComponent {
  readonly shape = input<StatusShape>('hollow');
  readonly kind = input<StatusKind>();
  /** The 30-pixel pill, for page headers. */
  readonly large = input(false);

  protected readonly look = computed<Look>(() => {
    const kind = this.kind();
    return kind ? STATUS_LOOK[kind] : BY_SHAPE[this.shape()];
  });
  protected readonly icon = computed<IconName | null>(() => {
    const icon = this.look().icon;
    return icon === 'live' ? null : icon;
  });
}
