import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import {
  PAGE_FIELD_ROLES,
  type PageField,
  type PageFieldRole,
} from '@orbit360/contract';
import { IconComponent } from '../../../../../shared/ui';
import { BuilderStore } from '../builder.store';
import { ColourFieldComponent } from '../theme/colour-field.component';
import { pairNote } from '../theme/contrast-notes';
import { FIELD_ROLES } from '../words';

/** The product's own surfaces, which stand where a theme writes no colour. */
const PRODUCT: Readonly<Record<PageFieldRole, string>> = {
  PAPER: 'var(--paper)',
  RAISED: 'var(--paper-raised)',
  TINT: 'color-mix(in oklab, var(--lavender) 26%, var(--paper-raised))',
  DEEP: 'light-dark(var(--ink), var(--paper-sunk-2))',
  ACCENT: 'light-dark(var(--royal-deep), var(--primary))',
};

const OWN_START: PageField = {
  kind: 'CUSTOM',
  background: '#12203a',
  ink: '#f6f3ea',
};

/**
 * What a page stands on: one of the theme's five surfaces, each shown in its
 * colour and named, or a pair of the page's own, whose contrast is said
 * beside it with what it needs.
 */
@Component({
  selector: 'app-field-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColourFieldComponent, IconComponent],
  template: `
    @let f = field();
    <div class="swatches" role="radiogroup" [attr.aria-label]="label()">
      @for (role of roles; track role) {
        <button
          type="button"
          role="radio"
          class="fswatch"
          [attr.aria-checked]="f.kind === 'ROLE' && f.role === role"
          (click)="changed.emit({ kind: 'ROLE', role })"
        >
          <span class="chip" [style.background]="colours()[role]"></span>
          <span class="word">{{ names[role] }}</span>
        </button>
      }
      <button
        type="button"
        role="radio"
        class="fswatch"
        [attr.aria-checked]="f.kind === 'CUSTOM'"
        (click)="own()"
      >
        <span
          class="chip own"
          [style.background]="f.kind === 'CUSTOM' ? f.background : null"
        ></span>
        <span class="word">Own</span>
      </button>
    </div>
    @if (f.kind === 'CUSTOM') {
      @let note = noteOf(f);
      <div class="own-pair">
        <app-colour-field
          label="Background"
          [value]="f.background"
          (changed)="changed.emit({ kind: 'CUSTOM', background: $event, ink: f.ink })"
        />
        <app-colour-field
          label="Ink"
          [value]="f.ink"
          (changed)="changed.emit({ kind: 'CUSTOM', background: f.background, ink: $event })"
        />
        <p class="contrast" [class.fails]="!note.passes">
          <app-icon [name]="note.passes ? 'check' : 'warning'" [size]="16" />
          <span>
            Contrast {{ note.ratio }}
            @if (!note.passes) {
              , needs at least {{ note.least }} to 1
            }
          </span>
        </p>
      </div>
    }
  `,
  styleUrl: './field-picker.component.scss',
})
export class FieldPickerComponent {
  readonly field = input.required<PageField>();
  readonly label = input('Field of the page');
  readonly changed = output<PageField>();

  private readonly store = inject(BuilderStore);

  protected readonly roles = PAGE_FIELD_ROLES;
  protected readonly names = FIELD_ROLES;
  /** Each surface in the colour the theme gives it; the product's own under a theme that writes none. */
  protected readonly colours = computed<Readonly<Record<PageFieldRole, string>>>(
    () => {
      const surfaces = this.store.resolved()?.theme.surfaces ?? null;
      if (surfaces === null) return PRODUCT;
      return Object.fromEntries(
        PAGE_FIELD_ROLES.map((role) => [role, surfaces[role].light.background]),
      ) as Record<PageFieldRole, string>;
    },
  );

  protected noteOf(field: Extract<PageField, { kind: 'CUSTOM' }>) {
    return pairNote(field.background, field.ink);
  }

  protected own(): void {
    if (this.field().kind !== 'CUSTOM') this.changed.emit(OWN_START);
  }
}
