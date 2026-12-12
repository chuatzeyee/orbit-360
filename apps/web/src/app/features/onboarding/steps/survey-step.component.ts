import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { assistStarters } from '@orbit360/engine';
import { firstValueFrom } from 'rxjs';
import { IconComponent } from '../../../shared/ui';
import { SurveyApi } from '../../admin/surveys/survey-api.service';
import { NO_STAGE, onceDrawn, SETUP_STAGE } from '../motion/setup-stage';
import { SetupStore } from '../setup.store';
import { saidOf } from '../setup.words';
import type { WizardStep } from './wizard-step';

type Choice = assistStarters.StarterKey | 'BLANK';

interface StarterCard {
  readonly key: assistStarters.StarterKey;
  readonly name: string;
  /** How many questions each section holds, in order: what the card draws. */
  readonly sections: readonly number[];
  readonly questions: string;
}

const CARDS: readonly StarterCard[] = assistStarters.STARTER_KEYS.map((key) => {
  const sections = assistStarters.STARTERS[key].sections.map(
    (section) => section.questions.length,
  );
  const total = sections.reduce((sum, each) => sum + each, 0);
  return {
    key,
    name: assistStarters.STARTER_NAMES[key],
    sections,
    questions: `${total} questions`,
  };
});

/**
 * The first survey: one of the starter questionnaires, published as it
 * stands so that a cycle can use it at once, or a blank one written in the
 * editor. A starter can be edited afterwards under Surveys.
 */
@Component({
  selector: 'app-setup-survey',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <div #vis class="vis">
      <div class="sv" aria-hidden="true">
        @if (drawn(); as card) {
          @for (section of card.sections; track $index) {
            <span class="sr" data-in="bars" [attr.data-o]="$index + 1">
              @for (q of dots(section); track q) {
                <i></i>
              }
            </span>
          }
        } @else {
          @for (step of scale; track step) {
            <span class="sr none" data-in="bars" [attr.data-o]="step + 1">
              <i [style.width.%]="28 + step * 18" [class.lit]="made()"></i>
            </span>
          }
        }
      </div>
    </div>
    <div class="fields">
      @if (have(); as have) {
        <div class="have" data-in="rise" data-o="2">
          <span class="tick"><app-icon name="check" [size]="18" /></span>
          <b>{{ have }}</b>
          <a class="link" routerLink="/admin/surveys">Surveys</a>
        </div>
      } @else {
        @if (drafts(); as drafts) {
          <div class="have" data-in="rise" data-o="2">
            <span class="tick wait"><app-icon name="edit" [size]="18" /></span>
            <b>{{ drafts }}</b>
            <a class="link" routerLink="/admin/surveys">Surveys</a>
          </div>
        }
        <fieldset class="cards">
          <legend class="vh">Start from</legend>
          @for (card of cards; track card.key) {
            <label
              class="card-pick"
              [class.on]="choice() === card.key"
              data-in="rise"
              [attr.data-o]="$index + 2"
            >
              <input
                type="radio"
                name="starter"
                [value]="card.key"
                [checked]="choice() === card.key"
                (change)="choose(card.key)"
              />
              <span class="lines" aria-hidden="true">
                @for (section of card.sections; track $index) {
                  <span class="sec">
                    @for (q of dots(section); track q) {
                      <i></i>
                    }
                  </span>
                }
              </span>
              <span class="nm">{{ card.name }}</span>
              <span class="q">{{ card.questions }}</span>
            </label>
          }
          <label
            class="card-pick blank"
            [class.on]="choice() === 'BLANK'"
            data-in="rise"
            [attr.data-o]="cards.length + 2"
          >
            <input
              type="radio"
              name="starter"
              value="BLANK"
              [checked]="choice() === 'BLANK'"
              (change)="choose('BLANK')"
            />
            <span class="lines plus" aria-hidden="true"
              ><app-icon name="add" [size]="24"
            /></span>
            <span class="nm">Blank</span>
            <span class="q">Write your own</span>
          </label>
        </fieldset>
      }
      @if (said(); as said) {
        <p class="said" role="alert">
          <app-icon name="warning" [size]="16" />{{ said }}
        </p>
      }
    </div>
  `,
  styleUrl: './step.scss',
  styles: `
    .tick.wait {
      background: var(--amber-wash);
      color: var(--amber-deep);
    }
    /* The survey chosen, drawn large: a row of marks for each of its sections. Before one is, a scale. */
    .sv {
      display: grid;
      align-content: center;
      gap: 10px;
      width: 100%;
      min-height: 124px;
      padding: var(--space-4) var(--space-5);
    }
    .sv .sr {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .sv .sr i {
      width: 30px;
      height: 11px;
      border-radius: 6px;
      background: var(--hue);
      transform-origin: 0 50%;
    }
    .sv .sr:nth-child(2) i {
      background: var(--royal);
    }
    .sv .sr:nth-child(3) i {
      background: var(--coral);
    }
    .sv .sr:nth-child(4) i {
      background: var(--iris);
    }
    .sv .sr:nth-child(5) i {
      background: var(--lavender);
    }
    .sv .none i {
      background: var(--hue);
      opacity: 0.35;
    }
    .sv .none i.lit {
      opacity: 1;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-3);
    }
    .card-pick {
      position: relative;
      display: grid;
      gap: var(--space-1);
      align-content: start;
      padding: var(--space-4);
      border: 1px solid var(--rule-2);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
      cursor: pointer;
      transition: transform var(--motion-open) var(--ease);
    }
    .card-pick:hover {
      border-color: var(--rule-3);
    }
    /* The one chosen lifts, and the others stand back. */
    .card-pick.on {
      border-color: var(--royal);
      background: var(--royal-wash);
      box-shadow: inset 0 0 0 1px var(--royal);
      transform: translateY(-4px);
    }
    .cards:has(.on) .card-pick:not(.on) .lines {
      opacity: 0.45;
    }
    .card-pick input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .card-pick:has(input:focus-visible) {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: var(--focus-offset);
    }
    .lines {
      display: grid;
      gap: 6px;
      align-content: center;
      min-height: 64px;
      margin-bottom: var(--space-2);
      transition: opacity var(--motion-open) var(--ease);
    }
    .sec {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .sec i {
      width: 14px;
      height: 6px;
      border-radius: 3px;
      background: var(--iris);
      opacity: 0.55;
    }
    .sec:nth-child(2) i {
      background: var(--royal);
    }
    .sec:nth-child(3) i {
      background: var(--coral);
    }
    .sec:nth-child(4) i {
      background: var(--orchid);
    }
    .plus {
      justify-items: start;
      color: var(--ink-3);
    }
    .blank {
      border-style: dashed;
    }
    .nm {
      font: var(--type-item);
      color: var(--ink);
    }
    .q {
      color: var(--ink-3);
      font: var(--type-small);
    }
    @media (min-width: 901px) {
      .sv {
        gap: 18px;
        padding: var(--space-8);
      }
      .sv .sr {
        gap: 8px;
      }
      .sv .sr i {
        width: 38px;
        height: 14px;
        border-radius: 7px;
      }
    }
    @media (max-width: 359px) {
      .cards {
        grid-template-columns: minmax(0, 1fr);
      }
      .lines {
        min-height: 0;
      }
    }
  `,
})
export class SurveyStepComponent implements WizardStep {
  private readonly api = inject(SurveyApi);
  private readonly store = inject(SetupStore);
  private readonly router = inject(Router);
  private readonly stage = inject(SETUP_STAGE, { optional: true }) ?? NO_STAGE;
  private readonly injector = inject(Injector);
  private readonly vis = viewChild<ElementRef<HTMLElement>>('vis');
  /** The steps of a scale, drawn until a survey is chosen. */
  protected readonly scale = [0, 1, 2, 3, 4];

  protected readonly cards = CARDS;
  protected readonly choice = signal<Choice | null>(null);
  protected readonly said = signal('');
  readonly busy = signal(false);

  protected readonly made = computed(() => (this.store.facts().surveys ?? 0) > 0);
  /** The starter whose sections the drawing shows: the one chosen. */
  protected readonly drawn = computed(
    () => CARDS.find(({ key }) => key === this.choice()) ?? null,
  );
  protected readonly have = computed(() => {
    const surveys = this.store.facts().surveys ?? 0;
    return surveys === 0 ? '' : surveys === 1 ? '1 survey' : `${surveys} surveys`;
  });
  /** Surveys written and not yet published: a cycle cannot use them. */
  protected readonly drafts = computed(() => {
    const drafts = (this.store.facts().drafts ?? 0) - (this.store.facts().surveys ?? 0);
    return drafts <= 0 ? '' : drafts === 1 ? '1 draft' : `${drafts} drafts`;
  });
  readonly ready = computed(() => this.made() || this.choice() !== null);

  /** A survey is chosen: its sections are drawn, a mark for each question. */
  protected choose(choice: Choice): void {
    this.choice.set(choice);
    onceDrawn(this.injector, () => this.stage.replay(this.vis()?.nativeElement));
  }

  protected dots(questions: number): readonly number[] {
    return Array.from({ length: questions }, (_, at) => at);
  }

  async carryOn(): Promise<boolean> {
    const choice = this.choice();
    if (this.made() || choice === null) {
      return true;
    }
    if (choice === 'BLANK') {
      // The editor is the place to write one; the wizard opens here again afterwards.
      void this.router.navigateByUrl('/admin/surveys/new/details');
      return false;
    }
    const draft = assistStarters.starterDraft(choice);
    this.busy.set(true);
    this.said.set('');
    try {
      const created = await firstValueFrom(
        this.api.create({ title: draft.title, displayMode: draft.displayMode }),
      );
      const saved = await firstValueFrom(
        this.api.saveDraft(created.id, {
          ...draft,
          editCounter: created.editCounter,
        }),
      );
      this.store.note({ drafts: (this.store.facts().drafts ?? 0) + 1 });
      await firstValueFrom(
        this.api.publish(created.id, { editCounter: saved.editCounter }),
      );
      this.store.note({ surveys: (this.store.facts().surveys ?? 0) + 1 });
      return true;
    } catch (error) {
      this.said.set(saidOf(error));
      // Created but not published: it is in Surveys as a draft, and the step shows it.
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
