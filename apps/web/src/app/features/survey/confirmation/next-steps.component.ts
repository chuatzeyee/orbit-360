import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { DateOnly, IsoDateTime } from '@orbit360/contract';
import {
  IconComponent,
  type IconName,
  formatDateOnly,
  formatDateTime,
} from '../../../shared/ui';
import { numberWord } from '../stand-ins/words';

interface Step {
  readonly icon: IconName;
  readonly title: string;
  readonly note: string;
  readonly done: boolean;
}

/**
 * What happens next, after a submission: the four steps
 * the product takes, as a horizontal timeline that turns vertical on a phone. Only the
 * first is done; the others say what the product does, with the cycle's due date and,
 * where the feedback is anonymous, the cycle's own minimum. Nothing here is a promise
 * of a date the product does not hold.
 */
@Component({
  selector: 'app-next-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <ol class="steps">
      @for (step of steps(); track step.title) {
        <li [class.done]="step.done">
          <span class="ns" aria-hidden="true">
            <app-icon [name]="step.done ? 'check' : step.icon" [size]="18" />
          </span>
          <b>{{ step.title }}</b>
          @if (step.note) {
            <span class="note">{{ step.note }}</span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .steps {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--space-4);
    }

    li {
      position: relative;
      display: grid;
      align-content: start;
      gap: 4px;
      padding-top: 52px;
      font: var(--type-small);
    }

    li::before {
      content: '';
      position: absolute;
      top: 17px;
      left: 44px;
      right: -12px;
      height: 2px;
      background: repeating-linear-gradient(
        90deg,
        var(--rule-2) 0 6px,
        transparent 6px 11px
      );
    }

    li:last-child::before {
      display: none;
    }

    li.done::before {
      background: linear-gradient(90deg, var(--emerald), var(--rule-2));
    }

    .ns {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border: var(--border-hair);
      border-radius: 12px;
      background: var(--paper-sunk);
      color: var(--ink-2);
    }

    .done .ns {
      border-color: var(--emerald);
      background: var(--emerald);
      color: var(--paper-raised);
    }

    b {
      font-weight: 640;
      color: var(--ink);
    }

    .note {
      font: var(--type-xs);
      color: var(--ink-3);
    }

    @media (max-width: 760px) {
      .steps {
        grid-template-columns: minmax(0, 1fr);
        gap: 0;
      }

      li {
        padding: 4px 0 20px 52px;
        min-height: 56px;
      }

      li::before {
        top: 40px;
        bottom: 0;
        left: 17px;
        right: auto;
        width: 2px;
        height: auto;
        background: repeating-linear-gradient(
          180deg,
          var(--rule-2) 0 6px,
          transparent 6px 11px
        );
      }

      li.done::before {
        background: linear-gradient(180deg, var(--emerald), var(--rule-2));
      }
    }
  `,
})
export class NextStepsComponent {
  /** When the feedback was submitted. */
  readonly sentAt = input<IsoDateTime | null>(null);
  /** The cycle's due date. */
  readonly dueDate = input.required<DateOnly>();
  /** The smallest minimum of the anonymous groups the feedback is in; null where none is anonymous. */
  readonly minimum = input<number | null>(null);

  protected readonly steps = computed<readonly Step[]>(() => {
    const minimum = this.minimum();
    return [
      {
        icon: 'submit',
        title: 'Feedback submitted',
        note: formatDateTime(this.sentAt()) || 'Cannot be changed',
        done: true,
      },
      {
        icon: 'closes',
        title: 'Review closes',
        note: `Due ${formatDateOnly(this.dueDate())}`,
        done: false,
      },
      {
        icon: 'computed',
        title: 'Results are computed',
        note:
          minimum === null
            ? 'Answers with your name are shown in full'
            : `Groups of fewer than ${numberWord(minimum)} are not shown`,
        done: false,
      },
      {
        icon: 'publish',
        title: 'Reports are released',
        note: '',
        done: false,
      },
    ];
  });
}
