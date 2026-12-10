import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  contentChildren,
  forwardRef,
  inject,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { uniqueName } from '../choice/unique-name';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';

/** One panel of a set of tabs. Its label, and an optional second line, name its tab. */
@Component({
  selector: 'app-tab-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tabpanel',
    class: 'tab-panel',
    tabindex: '0',
    '[id]': 'tabs.panelId(this)',
    '[attr.aria-labelledby]': 'tabs.tabId(this)',
    '[hidden]': '!tabs.isSelected(this)',
  },
  template: `<ng-content />`,
})
export class TabPanelComponent {
  readonly key = input.required<string>();
  readonly label = input.required<string>();
  /** A second line under the name: "64 words", "Nothing yet". */
  readonly note = input('');
  /** An icon before the name, and a count in a badge after it. */
  readonly icon = input<IconName>();
  readonly count = input<number>();

  protected readonly tabs: TabsComponent = inject(forwardRef(() => TabsComponent));
}

/**
 * A set of tabs on the authoring pattern with automatic activation: one
 * tab in the tab order; Left, Right, Home and End move and select; each panel tied to
 * its tab. A panel that is not selected is hidden, not removed, so what was typed in it
 * is kept.
 */
@Component({
  selector: 'app-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="tabs" role="tablist" [attr.aria-label]="label()">
      @for (panel of panels(); track panel) {
        <button
          #tab
          type="button"
          role="tab"
          class="tab"
          [id]="tabId(panel)"
          [attr.aria-selected]="isSelected(panel)"
          [attr.aria-controls]="panelId(panel)"
          [tabindex]="isSelected(panel) ? 0 : -1"
          (click)="selected.set(panel.key())"
          (keydown)="pressed($event)"
        >
          <span class="tab-line">
            @if (panel.icon(); as name) {
              <app-icon [name]="name" [size]="18" />
            }
            {{ panel.label() }}
            @if (panel.count() !== undefined) {
              <span class="badge">{{ panel.count() }}</span>
            }
          </span>
          @if (panel.note()) {
            <span class="tab-note">{{ panel.note() }}</span>
          }
        </button>
      }
    </div>
    <ng-content />
  `,
})
export class TabsComponent {
  /** The name of the set of tabs. */
  readonly label = input.required<string>();
  /** The key of the selected panel. The first panel is selected until one is chosen. */
  readonly selected = model<string>();

  protected readonly panels = contentChildren(TabPanelComponent);
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tab');
  private readonly base = uniqueName('tabs');

  private readonly current = computed(() => {
    const panels = this.panels();
    return panels.find((panel) => panel.key() === this.selected()) ?? panels[0];
  });

  isSelected(panel: TabPanelComponent): boolean {
    return panel === this.current();
  }

  tabId(panel: TabPanelComponent): string {
    return `${this.base}-tab-${this.panels().indexOf(panel)}`;
  }

  panelId(panel: TabPanelComponent): string {
    return `${this.base}-panel-${this.panels().indexOf(panel)}`;
  }

  protected pressed(event: KeyboardEvent): void {
    const panels = this.panels();
    const last = panels.length - 1;
    const at = panels.indexOf(this.current());
    const to: Record<string, number> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.selected.set(panels[next].key());
    this.buttons()[next].nativeElement.focus();
  }
}
