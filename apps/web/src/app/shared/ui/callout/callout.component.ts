import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';

/** The tones of a callout. */
export type CalloutTone = 'info' | 'anonymity' | 'warning' | 'success' | 'withheld';

const ICON: Record<CalloutTone, IconName> = {
  info: 'info',
  anonymity: 'anonymity',
  warning: 'warning',
  success: 'submitted',
  withheld: 'withheld',
};

/**
 * A callout: a tinted wash, the icon in the tone's deep, a
 * bold first line, then the body (projected) in ink-2. Info is royal, anonymity
 * lavender, warning amber, success emerald, withheld the rose hatch. It is a note: it
 * never interrupts, and an error that needs action is an `.alert` with role alert.
 */
@Component({
  selector: 'app-callout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'note', '[class]': "'callout ' + tone()" },
  template: `
    <app-icon [name]="icon() ?? defaultIcon()" />
    <div>
      @if (heading()) {
        <b>{{ heading() }}</b>
      }
      <p><ng-content /></p>
    </div>
  `,
})
export class CalloutComponent {
  readonly tone = input<CalloutTone>('info');
  readonly heading = input('');
  readonly icon = input<IconName>();

  protected readonly defaultIcon = computed(() => ICON[this.tone()]);
}
