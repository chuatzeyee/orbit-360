// The plain blocks: a list of facts, a separator, a spacer, the page number, the
// copyright line, and the report's own statement where a page has nothing it may show.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import type {
  CopyrightView,
  FactsView,
  PageNumberView,
  SeparatorView,
  SpacerView,
  StatementView,
} from '@orbit360/contract';
import { SiteSettingsStore } from '../../../../core/site/site-settings.store';
import { blockIn, stepOf } from './block-motion';

@Component({
  selector: 'app-dv-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-facts' },
  template: `
    @let m = motion();
    <dl class="nv-meta nv-meta--l">
      @for (fact of view().facts; track $index; let at = $index) {
        <div [attr.data-in]="m.part" [attr.data-o]="step(at)">
          <dt>{{ fact.label }}</dt>
          <dd>{{ fact.text }}</dd>
        </div>
      }
    </dl>
  `,
})
export class FactsBlockComponent {
  readonly view = input.required<FactsView>();

  protected readonly motion = computed(() => blockIn(this.view()));

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }
}

@Component({
  selector: 'app-dv-separator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-sep', role: 'separator' },
  template: `<i
    [attr.data-style]="view().style"
    [attr.data-in]="lineIn()"
  ></i>`,
})
export class SeparatorBlockComponent {
  readonly view = input.required<SeparatorView>();

  /** A line is drawn from its start where it is drawn in or grows; otherwise it appears where it stands. */
  protected readonly lineIn = computed(() => {
    const { entrance, still } = blockIn(this.view());
    if (still) {
      return null;
    }
    return entrance === 'FADE' ? 'fade' : 'rule';
  });
}

@Component({
  selector: 'app-dv-spacer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'dv-spacer',
    'aria-hidden': 'true',
    '[attr.data-size]': 'view().size',
  },
  template: '',
})
export class SpacerBlockComponent {
  readonly view = input.required<SpacerView>();
}

@Component({
  selector: 'app-dv-page-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-page-no nv-num', '[attr.data-in]': 'motion().part' },
  template: `{{ view().text }}`,
})
export class PageNumberBlockComponent {
  readonly view = input.required<PageNumberView>();

  protected readonly motion = computed(() => blockIn(this.view()));
}

@Component({
  selector: 'app-dv-copyright',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-copyright' },
  template: `
    @if (line(); as shown) {
      <p
        class="dv-copyright__line"
        [attr.title]="shown"
        [attr.data-in]="motion().part"
      >
        {{ shown }}
      </p>
    }
  `,
})
export class CopyrightBlockComponent {
  readonly view = input.required<CopyrightView>();

  private readonly site = inject(SiteSettingsStore);

  protected readonly motion = computed(() => blockIn(this.view()));

  /** The design's line; where it has none, the site's; nothing where both are blank. */
  protected readonly line = computed(() => {
    const own = this.view().text?.trim() ?? '';
    const line = own || (this.site.settings()?.copyrightLine?.trim() ?? '');
    return line === '' ? null : line;
  });
}

@Component({
  selector: 'app-dv-statement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-statement' },
  template: `<p class="nv-lede" [attr.data-in]="motion().part">
    {{ view().text }}
  </p>`,
})
export class StatementBlockComponent {
  readonly view = input.required<StatementView>();

  protected readonly motion = computed(() => blockIn(this.view()));
}
