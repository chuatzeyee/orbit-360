import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { assistStarters } from '@orbit360/engine';
import { firstValueFrom } from 'rxjs';
import { IconComponent } from '../../../shared/ui';
import { SurveyApi } from '../../admin/surveys/survey-api.service';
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
    @if (have(); as have) {
      <div class="have rise">
        <span class="tick"><app-icon name="check" [size]="18" /></span>
        <b>{{ have }}</b>
        <a class="link" routerLink="/admin/surveys">Surveys</a>
      </div>
    } @else {
      @if (drafts(); as drafts) {
        <div class="have rise">
          <span class="tick wait"><app-icon name="edit" [size]="18" /></span>
          <b>{{ drafts }}</b>
          <a class="link" routerLink="/admin/surveys">Surveys</a>
        </div>
      }
      <fieldset class="cards rise">
        <legend class="vh">Start from</legend>
        @for (card of cards; track card.key) {
          <label class="card-pick" [class.on]="choice() === card.key">
            <input
              type="radio"
              name="starter"
              [value]="card.key"
              [checked]="choice() === card.key"
              (change)="choice.set(card.key)"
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
        <label class="card-pick blank" [class.on]="choice() === 'BLANK'">
          <input
            type="radio"
            name="starter"
            value="BLANK"
            [checked]="choice() === 'BLANK'"
            (change)="choice.set('BLANK')"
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
  `,
  styleUrl: './step.scss',
  styles: `
    .tick.wait {
      background: var(--amber-wash);
      color: var(--amber-deep);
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
      transition:
        border-color var(--motion-open) var(--ease),
        background-color var(--motion-open) var(--ease);
    }
    .card-pick:hover {
      border-color: var(--rule-3);
    }
    .card-pick.on {
      border-color: var(--royal);
      background: var(--royal-wash);
      box-shadow: inset 0 0 0 1px var(--royal);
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

  protected readonly cards = CARDS;
  protected readonly choice = signal<Choice | null>(null);
  protected readonly said = signal('');
  readonly busy = signal(false);

  private readonly made = computed(() => (this.store.facts().surveys ?? 0) > 0);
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
