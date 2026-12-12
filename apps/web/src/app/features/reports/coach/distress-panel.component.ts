import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { COACH, DISTRESS } from './coach.words';

/**
 * Who to talk to. A fixed text written by people, the contact the
 * organisation's super administrator set, and three telephone numbers in
 * Singapore. It is shown in place of the conversation, with no composer: the
 * coach does not carry on as if nothing was said, unless the reader says
 * to. Nothing here is sent, counted or recorded.
 */
@Component({
  selector: 'app-distress-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel" aria-labelledby="distress-title" data-testid="distress">
      <h3 id="distress-title">{{ words.title }}</h3>
      @for (line of words.text; track line) {
        <p>{{ line }}</p>
      }
      @if (supportContact(); as contact) {
        <dl class="mine">
          <dt>{{ words.inOrganisation }}</dt>
          <dd>{{ contact }}</dd>
        </dl>
      }
      <ul class="lines">
        @for (line of words.lines; track line.number) {
          <li>
            <span>{{ line.name }}</span>
            <a class="num" [href]="'tel:' + line.number">{{ line.number }}</a>
          </li>
        }
      </ul>
      <div class="acts">
        <button type="button" class="btn secondary" data-testid="distress-back" (click)="toCoach.emit()">
          {{ coach.toCoach }}
        </button>
        <button type="button" class="btn primary" (click)="toReport.emit()">
          {{ coach.toReport }}
        </button>
        <button type="button" class="btn secondary" (click)="toGuide.emit()">
          {{ coach.toGuide }}
        </button>
      </div>
    </section>
  `,
  styles: `
    .panel {
      display: grid;
      gap: var(--space-4);
      padding: var(--space-5) var(--space-4);
    }
    h3 {
      margin: 0;
      font: var(--type-statement);
    }
    p {
      margin: 0;
    }
    dl {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: var(--space-3);
      border-radius: var(--radius-control);
      background: var(--primary-wash);
    }
    dt {
      color: var(--ink-3);
      font: var(--type-small);
    }
    dd {
      margin: 0;
      font-weight: 650;
      overflow-wrap: anywhere;
    }
    .lines {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lines li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-height: var(--target-min, 44px);
      padding: 0 var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .num {
      display: inline-flex;
      align-items: center;
      min-height: var(--target-min, 44px);
      padding: 0 var(--space-2);
      color: var(--primary);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      font-size: 1.125rem;
      text-decoration: none;
    }
    .acts {
      display: grid;
      gap: var(--space-3);
    }
    .acts .btn {
      min-height: var(--target-min, 44px);
    }
  `,
})
export class DistressPanelComponent {
  /** Whom the organisation's super administrator named. */
  readonly supportContact = input<string | null>(null);
  /** Back to the conversation: the panel may have opened on a message that said no such thing. */
  readonly toCoach = output<void>();
  readonly toReport = output<void>();
  readonly toGuide = output<void>();

  protected readonly words = DISTRESS;
  protected readonly coach = COACH;
}
