import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import type { SectionId } from '@orbit360/contract';
import { IconComponent } from '../../../shared/ui';

/** A section as a move names it. */
export interface SectionRef {
  readonly id: SectionId;
  readonly name: string;
}

/**
 * The moves at the foot of a section of a form shown one section at a time, as the sticky glass footer of focus mode: back to the section before, a ghost button, and on to the one after, the go
 * button. Each is named for where it leads, and neither is ever refused.
 */
@Component({
  selector: 'app-section-foot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  styleUrl: './section-foot.component.scss',
  template: `
    @if (previous(); as before) {
      <button type="button" class="btn ghost back" (click)="go.emit(before.id)">
        <app-icon name="back" [size]="18" />Back to {{ before.name }}
      </button>
    }
    @if (next(); as after) {
      <button type="button" class="btn go on" (click)="go.emit(after.id)">
        Continue to {{ after.name }}<app-icon name="next" [size]="18" />
      </button>
    }
  `,
})
export class SectionFootComponent {
  readonly previous = input.required<SectionRef | null>();
  readonly next = input.required<SectionRef | null>();
  readonly go = output<SectionId>();
}
