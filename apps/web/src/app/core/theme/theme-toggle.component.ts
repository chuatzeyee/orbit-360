import { Component, computed, inject } from '@angular/core';
import { IconComponent, TooltipDirective } from '../../shared/ui';
import { ThemeService } from './theme.service';

/**
 * The theme control of the bar, on every page. It shows, and is named for,
 * the theme it would switch to: a moon on a light page, a sun on a dark one.
 */
@Component({
  selector: 'app-theme-toggle',
  imports: [IconComponent, TooltipDirective],
  template: `
    <button
      type="button"
      class="icon-btn"
      [attr.aria-label]="name()"
      [appTooltip]="name()"
      (click)="theme.toggle()"
    >
      <app-icon [name]="other() === 'dark' ? 'theme-dark' : 'theme-light'" />
    </button>
  `,
})
export class ThemeToggleComponent {
  protected readonly theme = inject(ThemeService);

  protected readonly other = computed(() =>
    this.theme.theme() === 'dark' ? 'light' : 'dark',
  );
  protected readonly name = computed(() => `Switch to ${this.other()} theme`);
}
