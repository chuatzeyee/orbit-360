import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { Tone } from '../status/status.component';
import { GROUPS, GROUP_HUE, Group, groupArc } from './arcs';

/** The graphics of the empty, error and explainer states. */
export type IllustrationName =
  | 'empty-inbox'
  | 'empty-list'
  | 'empty-search'
  | 'not-found'
  | 'no-access'
  | 'error'
  | 'offline'
  | 'session-ended'
  | 'anonymity-explainer';

type ArcLook = 'group' | 'slate' | 'rose' | 'dotted' | 'none';

interface Recipe {
  readonly arcs: Record<Group, ArcLook>;
  readonly icon: IconName;
  readonly tone: Tone;
  readonly ripple: boolean;
}

const ALL = (look: ArcLook): Record<Group, ArcLook> => ({
  self: look,
  manager: look,
  peer: look,
  report: look,
});

const RECIPES: Record<IllustrationName, Recipe> = {
  'empty-inbox': {
    arcs: ALL('group'),
    icon: 'submitted',
    tone: 'emerald',
    ripple: true,
  },
  'empty-list': {
    arcs: ALL('group'),
    icon: 'survey',
    tone: 'iris',
    ripple: true,
  },
  'empty-search': {
    arcs: ALL('none'),
    icon: 'empty-search',
    tone: 'slate',
    ripple: true,
  },
  'not-found': {
    arcs: { ...ALL('group'), report: 'none' },
    icon: 'lost',
    tone: 'royal',
    ripple: true,
  },
  'no-access': {
    arcs: ALL('slate'),
    icon: 'no-access',
    tone: 'slate',
    ripple: false,
  },
  error: {
    arcs: { ...ALL('slate'), manager: 'rose' },
    icon: 'server-error',
    tone: 'rose',
    ripple: false,
  },
  offline: {
    arcs: { ...ALL('slate'), manager: 'rose' },
    icon: 'offline',
    tone: 'rose',
    ripple: false,
  },
  'session-ended': {
    arcs: ALL('group'),
    icon: 'withheld',
    tone: 'royal',
    ripple: true,
  },
  'anonymity-explainer': {
    arcs: { ...ALL('group'), report: 'dotted' },
    icon: 'anonymity',
    tone: 'lavender',
    ripple: true,
  },
};

const STROKE: Record<Exclude<ArcLook, 'none'>, (group: Group) => string> = {
  group: (group) => GROUP_HUE[group],
  slate: () => 'var(--slate)',
  rose: () => 'var(--rose)',
  dotted: () => 'var(--rose)',
};

/**
 * One graphic of the set: the Orbit as a halo (arcs in the group hues, or slate, or one
 * rose; a missing or dotted arc where something is absent or withheld), hairline
 * ripples, and one icon tile at the centre. No people, no faces, no mascots. Without a
 * `label` it is decoration and hidden from assistive technology; with one it is an
 * image of that name. `icon` and `tone` change the tile, for the empty list of each
 * area (surveys iris, cycles amber, people orchid, reports emerald).
 */
@Component({
  selector: 'app-illustration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'ill',
    '[style.--ill]': 'size() + "px"',
    '[attr.role]': "label() ? 'img' : null",
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': "label() ? null : 'true'",
  },
  template: `
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      @if (recipe().ripple) {
        <circle class="ripple dashed" cx="60" cy="60" r="58" />
        <circle class="ripple" cx="60" cy="60" r="41" />
      }
      @for (arc of arcs(); track arc.group) {
        <path
          class="arc"
          [class.dotted]="arc.dotted"
          [attr.d]="arc.d"
          [style.stroke]="arc.stroke"
          [style.--i]="$index"
          pathLength="64"
        />
      }
    </svg>
    <span
      class="tile xl"
      [style.--tw]="'var(--' + tileTone() + '-wash)'"
      [style.--td]="'var(--' + tileTone() + '-deep)'"
    >
      <app-icon [name]="tileIcon()" [size]="28" />
    </span>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      width: var(--ill, 132px);
      height: var(--ill, 132px);
      flex: none;
    }

    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .ripple {
      fill: none;
      stroke: var(--rule-2);
      stroke-width: 0.6;
    }

    .ripple.dashed {
      stroke-dasharray: 1 3;
    }

    .arc {
      fill: none;
      stroke-width: 5;
      stroke-linecap: round;
      stroke-dasharray: 64 64;
      animation: arc-in var(--motion-enter) var(--ease) both;
      animation-delay: calc(var(--i) * 90ms);
    }

    .arc.dotted {
      stroke-width: 4;
      stroke-dasharray: 0.1 5.2;
      animation: none;
    }

    @keyframes arc-in {
      from {
        stroke-dashoffset: 64;
      }
    }

    .tile {
      position: relative;
      box-shadow: var(--shadow-1);
    }
  `,
})
export class IllustrationComponent {
  readonly name = input.required<IllustrationName>();
  /** Rendered size in pixels. */
  readonly size = input(132);
  /** The tile's icon and hue, in place of the graphic's own. */
  readonly icon = input<IconName>();
  readonly tone = input<Tone>();
  /** Set when the graphic carries meaning alone: it is then an image of this name. */
  readonly label = input('');

  protected readonly recipe = computed(() => RECIPES[this.name()]);
  protected readonly tileIcon = computed(
    () => this.icon() ?? this.recipe().icon,
  );
  protected readonly tileTone = computed(
    () => this.tone() ?? this.recipe().tone,
  );
  protected readonly arcs = computed(() =>
    GROUPS.flatMap((group) => {
      const look = this.recipe().arcs[group];
      if (look === 'none') return [];
      return [
        {
          group,
          d: groupArc(group, 60, 60, 50),
          stroke: STROKE[look](group),
          dotted: look === 'dotted',
        },
      ];
    }),
  );
}
