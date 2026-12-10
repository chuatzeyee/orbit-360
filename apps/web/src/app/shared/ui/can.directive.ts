import {
  Directive,
  TemplateRef,
  ViewContainerRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { backendMode } from '../../core/backend/backend-mode';
import {
  capabilitiesOf,
  type Capability,
} from '../../core/backend/capabilities';

/**
 * Draws what it is put on only where this tab's backend can do it:
 * `*appCan="'surveyPictures'"` on a button, a tab or a menu entry. A control
 * whose operation has no counterpart is then not offered at all, instead of
 * being offered and refused.
 */
@Directive({ selector: '[appCan]' })
export class CanDirective {
  readonly appCan = input.required<Capability>();

  constructor() {
    const template = inject(TemplateRef<unknown>);
    const container = inject(ViewContainerRef);
    let drawn = false;
    effect(() => {
      const held = capabilitiesOf(backendMode()).has(this.appCan());
      if (held && !drawn) {
        container.createEmbeddedView(template);
      } else if (!held && drawn) {
        container.clear();
      }
      drawn = held;
    });
  }
}
