// The account of anonymity and the notice of the groups not shown, and the keys: the
// scale with its ends, what the two marks of a track mean, and the legend of the bands.
// The wording of the account and of the notice is the report's and is drawn as given.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { AnonymityView, KeyView } from '@orbit360/contract';
import { BandLabelComponent } from '../kit/band-label.component';
import { NeueBarComponent } from '../kit/neue-bar.component';
import { DESIGN_WORDS } from '../words';
import { blockIn, stepOf } from './block-motion';

@Component({
  selector: 'app-dv-anonymity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dv-anon', '[attr.data-variant]': 'view().variant' },
  template: `
    @let shown = view();
    @let m = motion();
    @if (shown.variant === 'NOTICE') {
      <div class="dv-notice" role="note" [attr.data-in]="m.part">
        @if (shown.heading; as heading) {
          <p class="dv-notice__h">
            {{ heading }}
            @if (shown.needed; as needed) {
              <span class="dv-notice__needed">{{ needed }}</span>
            }
          </p>
        }
        @for (line of shown.lines; track $index) {
          <p>{{ line.sentence }}</p>
        }
      </div>
    } @else {
      <ul class="dv-anon__lines">
        @for (line of shown.lines; track $index; let at = $index) {
          <li [attr.data-in]="m.part" [attr.data-o]="step(at)">
            {{ line.sentence }}
          </li>
        }
      </ul>
    }
  `,
})
export class AnonymityBlockComponent {
  readonly view = input.required<AnonymityView>();

  protected readonly motion = computed(() => blockIn(this.view()));

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }
}

@Component({
  selector: 'app-dv-key',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [BandLabelComponent, NeueBarComponent],
  host: { class: 'dv-key', '[attr.data-variant]': 'view().variant' },
  template: `
    @let shown = view();
    @let m = motion();
    @switch (shown.variant) {
      @case ('SCALE') {
        @if (shown.scale; as scale) {
          <app-neue-bar
            [steps]="scale.steps.length"
            [o]="m.o"
            [still]="m.still"
          />
          <p
            class="nv-bar__ends"
            [attr.data-in]="m.part"
            [attr.data-o]="m.o + 2"
          >
            <span
              ><b>{{ scale.min }}</b
              >{{ scale.minLabel }}</span
            >
            <span
              ><b>{{ scale.max }}</b
              >{{ scale.maxLabel }}</span
            >
          </p>
        } @else {
          <p class="dv-none" [attr.data-in]="m.part">{{ words.noScale }}</p>
        }
      }
      @case ('MARKS') {
        @if (shown.marks; as marks) {
          <p class="nv-legend" [attr.data-in]="m.part">
            <span><i data-mark="others"></i>{{ marks.others }}</span>
            @if (marks.self; as self) {
              <span><i data-mark="self"></i>{{ self }}</span>
            }
          </p>
        }
      }
      @default {
        @for (set of shown.bandSets; track set.key) {
          <div class="dv-bands" [attr.data-in]="m.part">
            <p class="dv-bands__name">{{ set.name }}</p>
            <ul>
              @for (band of set.bands; track $index) {
                <li>
                  <app-band-label [band]="band" />
                  <span class="nv-sub">{{ band.bounds }}</span>
                </li>
              }
            </ul>
            @if (set.directionSentence; as sentence) {
              <p class="nv-sub">{{ sentence }}</p>
            }
          </div>
        }
      }
    }
  `,
})
export class KeyBlockComponent {
  readonly view = input.required<KeyView>();

  protected readonly words = DESIGN_WORDS;
  protected readonly motion = computed(() => blockIn(this.view()));
}
