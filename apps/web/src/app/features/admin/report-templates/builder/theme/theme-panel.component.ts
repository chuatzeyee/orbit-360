import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import {
  DESIGN_BODY_FACES,
  DESIGN_CORNERS,
  DESIGN_DISPLAY_FACES,
  DESIGN_LINES,
  DESIGN_MOTION_LIMITS,
  DESIGN_TYPE_SCALES,
  MOTION_PACES,
  PALETTE_PRESETS,
  PALETTE_ROLES,
  type CustomPalette,
  type DesignTheme,
  type HexColour,
  type PalettePreset,
  type PaletteRole,
  type PaletteSet,
} from '@orbit360/contract';
import { reportDesignDefaultsThemePresets as presets } from '@orbit360/engine';
import { IconComponent, SwitchComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { CONTROLS, optionsOf } from '../ui/controls';
import {
  CORNERS,
  FACES,
  LINES,
  PACES,
  PALETTE_ROLES_WORDS,
  SCALES,
} from '../words';
import { ColourFieldComponent } from './colour-field.component';
import { type ContrastNote, notesOf } from './contrast-notes';

/** The three colours a preset is shown by. */
const SHOWN: readonly PaletteRole[] = ['paper', 'deep', 'accent'];
/** The product's own, where a preset writes no colour. */
const ORBIT_SHOWN = [
  'var(--paper)',
  'light-dark(var(--ink), var(--paper-sunk-2))',
  'light-dark(var(--royal-deep), var(--primary))',
];

type Half = 'light' | 'dark';

/**
 * The theme of the whole report: its palette (a preset, or colours of its
 * own with the contrast of each said beside it and the reason where one is
 * not enough), its faces, the scale of its type, its corners and lines, and
 * its pace. Every change is drawn on the canvas at once.
 */
@Component({
  selector: 'app-theme-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CONTROLS,
    ColourFieldComponent,
    IconComponent,
    NgTemplateOutlet,
    SwitchComponent,
  ],
  templateUrl: './theme-panel.component.html',
  styleUrl: './theme-panel.component.scss',
})
export class ThemePanelComponent {
  private readonly store = inject(BuilderStore);
  private readonly actions = inject(BuilderActions);

  protected readonly roles = PALETTE_ROLES;
  protected readonly roleNames = PALETTE_ROLES_WORDS;
  protected readonly limits = DESIGN_MOTION_LIMITS;
  protected readonly displayFaces = optionsOf(DESIGN_DISPLAY_FACES, FACES);
  protected readonly bodyFaces = optionsOf(DESIGN_BODY_FACES, FACES);
  protected readonly scales = optionsOf(DESIGN_TYPE_SCALES, SCALES);
  protected readonly corners = optionsOf(DESIGN_CORNERS, CORNERS);
  protected readonly lines = optionsOf(DESIGN_LINES, LINES);
  protected readonly paces = optionsOf(MOTION_PACES, PACES);
  protected readonly presetList = PALETTE_PRESETS.map((preset) => ({
    preset,
    name: presets.PALETTE_PRESET_NAMES[preset],
    colours:
      preset === 'ORBIT'
        ? ORBIT_SHOWN
        : SHOWN.map(
            (role) => presets.PALETTE_PRESET_COLOURS[preset].light[role],
          ),
  }));

  protected readonly theme = computed(() => this.store.design()?.theme ?? null);
  protected readonly motion = computed(
    () => this.store.design()?.motion ?? null,
  );
  protected readonly custom = computed(
    () => this.theme()?.palette.custom ?? null,
  );

  protected set(change: Partial<DesignTheme>): void {
    this.actions.changeTheme((theme) => ({ ...theme, ...change }));
  }

  protected setPreset(preset: PalettePreset): void {
    this.actions.changeTheme((theme) => ({
      ...theme,
      palette: { ...theme.palette, preset },
    }));
  }

  /** Colours of the design's own, starting from the ones it draws with now. */
  protected setOwn(on: boolean): void {
    this.actions.changeTheme((theme) => {
      const start: CustomPalette =
        presets.paletteOf(theme) ?? presets.PALETTE_PRESET_COLOURS.PAPER;
      return {
        ...theme,
        palette: { ...theme.palette, custom: on ? start : null },
      };
    });
  }

  /** A dark half of its own; without one the report keeps to its light half. */
  protected setDark(on: boolean): void {
    this.changeCustom((custom) => ({
      ...custom,
      dark: on ? presets.PALETTE_PRESET_COLOURS.INK.dark : null,
    }));
  }

  protected setColour(half: Half, role: PaletteRole, colour: HexColour): void {
    this.changeCustom((custom) => {
      const set = custom[half];
      return set === null
        ? custom
        : { ...custom, [half]: { ...set, [role]: colour } };
    }, `${half}.${role}`);
  }

  protected notes(set: PaletteSet, role: PaletteRole): readonly ContrastNote[] {
    return notesOf(set, role);
  }

  protected setPace(value: string): void {
    this.actions.changeMotion((motion) => ({
      ...motion,
      pace: value as (typeof MOTION_PACES)[number],
    }));
    this.store.play(null);
  }

  protected setDwell(seconds: number | null): void {
    if (seconds === null) return;
    this.actions.changeMotion((motion) => ({
      ...motion,
      dwellMs: Math.round(seconds * 1000),
    }));
  }

  private changeCustom(
    change: (custom: CustomPalette) => CustomPalette,
    key?: string,
  ): void {
    this.actions.changeTheme(
      (theme) =>
        theme.palette.custom === null
          ? theme
          : {
              ...theme,
              palette: {
                ...theme.palette,
                custom: change(theme.palette.custom),
              },
            },
      key,
    );
  }
}
