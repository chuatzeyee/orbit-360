import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  DESIGN_MOTION_LIMITS,
  PAGE_TRANSITIONS,
  type BlockEntrance,
  type BlockMotion,
  type DesignBlock,
  type PageTransition,
} from '@orbit360/contract';
import { reportDesignCheckMotionRules as rules } from '@orbit360/engine';
import { IconComponent, SwitchComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { CONTROLS, optionsOf } from '../ui/controls';
import { BUILDER, ENTRANCES, TRANSITIONS } from '../words';

/**
 * How a block comes on: its entrance, the step it starts on, a delay and a
 * length, and what it carries from the page before. With no block chosen it
 * is the page's own motion: how it arrives, how long Play stays, and whether
 * Play goes on. Every change is played at once on the canvas.
 */
@Component({
  selector: 'app-motion-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, IconComponent, SwitchComponent],
  template: `
    @if (block(); as b) {
      <section class="bgrp" aria-labelledby="m-in">
        <h3 class="bgrp-h" id="m-in">Entrance</h3>
        <app-b-select
          label="Comes on by"
          [options]="entrances()"
          [value]="b.motion.entrance"
          (changed)="setMotion({ entrance: $any($event) })"
        />
        @if (b.motion.entrance !== 'NONE') {
          <div class="two">
            <app-b-number
              label="Step"
              hint="Blocks come on in steps"
              [value]="b.motion.order"
              [min]="0"
              [max]="limits.orderMax"
              (changed)="setMotion({ order: $event ?? 0 })"
            />
            <app-b-number
              label="Delay in ms"
              [value]="b.motion.delayMs"
              [min]="0"
              [max]="limits.delayMax"
              [step]="limits.delayStep"
              (changed)="setMotion({ delayMs: $event ?? 0 })"
            />
          </div>
          <app-b-number
            label="Length in ms"
            placeholder="The stage's own"
            [value]="b.motion.durationMs"
            [min]="limits.durationMin"
            [max]="limits.durationMax"
            [step]="20"
            [emptyAllowed]="true"
            (changed)="setMotion({ durationMs: $event })"
          />
        }
        <button
          type="button"
          class="btn secondary sm play"
          (click)="store.play(b.id)"
        >
          <app-icon name="start" [size]="16" />Play this entrance
        </button>
      </section>
      <section class="bgrp" aria-labelledby="m-carry">
        <h3 class="bgrp-h" id="m-carry">Carry</h3>
        <app-switch
          label="Travels from the page before"
          [checked]="b.carry !== null"
          (checkedChange)="setCarry($event)"
        />
        @if (b.carry; as carry) {
          <app-b-text
            label="Shared key"
            hint="Two blocks on neighbouring pages with one key travel as one"
            [value]="carry.key"
            [max]="24"
            (changed)="setCarryKey($event)"
          />
          <app-switch
            label="One for each subject of a repeat"
            [checked]="carry.bySubject"
            (checkedChange)="setCarryBySubject($event)"
          />
        }
      </section>
    } @else if (store.page(); as page) {
      <section class="bgrp" aria-labelledby="m-page">
        <h3 class="bgrp-h" id="m-page">How the page arrives</h3>
        <app-b-select
          label="Transition"
          [options]="transitions"
          [value]="page.transition"
          (changed)="setTransition($event)"
        />
        <button
          type="button"
          class="btn secondary sm play"
          (click)="store.play(null)"
        >
          <app-icon name="start" [size]="16" />{{ words.playPage }}
        </button>
      </section>
      <section class="bgrp" aria-labelledby="m-play">
        <h3 class="bgrp-h" id="m-play">Play</h3>
        <app-switch
          label="Play goes on from this page"
          [checked]="page.auto"
          (checkedChange)="setAuto($event)"
        />
        <app-b-number
          label="Seconds on this page"
          [placeholder]="'The design’s ' + designDwell()"
          [value]="page.dwellMs === null ? null : page.dwellMs / 1000"
          [min]="limits.dwellMin / 1000"
          [max]="limits.dwellMax / 1000"
          [step]="0.5"
          [emptyAllowed]="true"
          (changed)="setDwell($event)"
        />
      </section>
    }
  `,
  styleUrl: './motion-tab.component.scss',
})
export class MotionTabComponent {
  /** The block chosen; `null` for the page's own motion. */
  readonly block = input<DesignBlock | null>(null);

  protected readonly store = inject(BuilderStore);
  private readonly actions = inject(BuilderActions);

  protected readonly words = BUILDER;
  protected readonly limits = DESIGN_MOTION_LIMITS;
  protected readonly transitions = optionsOf(PAGE_TRANSITIONS, TRANSITIONS);
  /** The entrances this kind of block may take, by the engine's table. */
  protected readonly entrances = computed(() => {
    const block = this.block();
    const allowed: readonly BlockEntrance[] = block
      ? rules.ENTRANCES_FOR[block.kind]
      : [];
    return optionsOf(allowed, ENTRANCES);
  });
  protected readonly designDwell = computed(
    () => (this.store.design()?.motion.dwellMs ?? 0) / 1000,
  );

  protected setMotion(change: Partial<BlockMotion>): void {
    const id = this.block()?.id;
    if (id === undefined) return;
    this.actions.changeBlock(
      id,
      (block) => ({ ...block, motion: { ...block.motion, ...change } }),
      'motion',
    );
    this.store.play(id);
  }

  protected setCarry(on: boolean): void {
    const id = this.block()?.id;
    if (id === undefined) return;
    this.actions.changeBlock(id, (block) => ({
      ...block,
      carry: on ? { key: block.id, bySubject: false } : null,
    }));
  }

  protected setCarryKey(typed: string): void {
    const id = this.block()?.id;
    const key = typed.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    if (id === undefined || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(key)) return;
    this.actions.changeBlock(
      id,
      (block) =>
        block.carry ? { ...block, carry: { ...block.carry, key } } : block,
      'carry',
    );
  }

  protected setCarryBySubject(bySubject: boolean): void {
    const id = this.block()?.id;
    if (id === undefined) return;
    this.actions.changeBlock(id, (block) =>
      block.carry ? { ...block, carry: { ...block.carry, bySubject } } : block,
    );
  }

  protected setTransition(value: string): void {
    this.actions.changePage((page) => ({
      ...page,
      transition: value as PageTransition,
    }));
  }

  protected setAuto(auto: boolean): void {
    this.actions.changePage((page) => ({ ...page, auto }));
  }

  protected setDwell(seconds: number | null): void {
    this.actions.changePage((page) => ({
      ...page,
      dwellMs: seconds === null ? null : Math.round(seconds * 1000),
    }));
  }
}
