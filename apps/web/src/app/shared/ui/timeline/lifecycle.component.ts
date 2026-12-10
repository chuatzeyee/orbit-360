import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/** One stage of a lifecycle. */
export interface Stage {
  readonly label: string;
  readonly state: 'done' | 'now' | 'todo';
  /** A date or a word beneath the label: "12 Oct", "Due 30 Nov". */
  readonly note?: string;
}

/**
 * The lifecycle stepper: stages as dots on a line,
 * done in royal with a check, the current one an iris ring with a soft halo, those to
 * come hairline. A cycle's real model is Draft, Active, Closed, Results computed,
 * Released, with Archived as an end note (`end`), not a stage. It is an ordered list;
 * the current stage is marked for assistive technology.
 */
@Component({
  selector: 'app-lifecycle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <ol class="life" [attr.aria-label]="label()" [style.--stages]="stages().length">
      @for (stage of stages(); track stage.label) {
        <li [class]="stage.state" [attr.aria-current]="stage.state === 'now' ? 'step' : null">
          <span class="dot" aria-hidden="true">
            @if (stage.state === 'done') {
              <app-icon name="check" [size]="14" />
            }
          </span>
          <b>{{ stage.label }}</b>
          @if (stage.note) {
            <span class="note">{{ stage.note }}</span>
          }
          @if (stage.state === 'done') {
            <span class="vh">, done</span>
          }
        </li>
      }
    </ol>
    @if (end()) {
      <p class="end"><app-icon name="archive" [size]="14" />{{ end() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .life {
      display: grid;
      grid-template-columns: repeat(var(--stages), minmax(0, 1fr));
    }

    li {
      position: relative;
      display: grid;
      align-content: start;
      gap: 4px;
      padding: 32px var(--space-2) 0 0;
      font: var(--type-xs);
      color: var(--ink-3);
    }

    li::before {
      content: '';
      position: absolute;
      top: 11px;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--paper-sunk-2);
    }

    li.done::before {
      background: linear-gradient(90deg, var(--royal), var(--iris));
    }

    li.now::before {
      background: linear-gradient(90deg, var(--iris) 0 24px, var(--paper-sunk-2) 24px);
    }

    li:first-child::before {
      left: 12px;
    }

    li:last-child::before {
      right: auto;
      width: 12px;
    }

    .dot {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      border: 2px solid var(--paper-sunk-2);
    }

    .done .dot {
      background: var(--royal-deep);
      border-color: var(--royal-deep);
      color: var(--paper-raised);
    }

    .now .dot {
      border-color: var(--iris-deep);
      box-shadow: 0 0 0 5px var(--iris-wash);
    }

    .now .dot::after {
      content: '';
      width: 8px;
      height: 8px;
      border-radius: var(--radius-round);
      background: var(--iris-deep);
    }

    b {
      font: 620 0.8125rem/1.3 var(--font-body);
      color: var(--ink);
    }

    .todo b {
      color: var(--ink-2);
      font-weight: 500;
    }

    .end {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: var(--space-3);
      font: var(--type-xs);
      color: var(--ink-3);
    }

    @container (max-width: 480px) {
      .note {
        display: none;
      }

      b {
        font-size: 0.75rem;
      }
    }
  `,
})
export class LifecycleComponent {
  readonly stages = input.required<readonly Stage[]>();
  readonly label = input('Lifecycle');
  /** The end note, where there is one: "Archived 3 Dec". */
  readonly end = input('');
}
