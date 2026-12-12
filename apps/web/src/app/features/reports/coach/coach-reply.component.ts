import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { COACH_FIXED_TEXT } from '@orbit360/contract';
import type { CoachItem } from './coach.store';
import { COACH, GROUP_LABEL } from './coach.words';

/**
 * One reply of the coach: its sentences, then the comments it points to as
 * quotations, then the figures as small rows, then its question. The
 * comments and the figures are the report's own, drawn by code from the
 * report on the page; a fixed reply is shown in Orbit's own copy of the
 * words. Everything is set as text: no HTML and no link can be drawn.
 */
@Component({
  selector: 'app-coach-reply',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text">{{ text() }}</p>
    @for (quote of item().drawn.quotes; track $index) {
      <figure class="quote">
        <blockquote>{{ quote.text }}</blockquote>
        <figcaption>{{ group[quote.group] }}, {{ quote.question }}</figcaption>
      </figure>
    }
    @if (item().drawn.figures.length) {
      <ul class="figures">
        @for (figure of item().drawn.figures; track figure.questionId + figure.group) {
          <li>
            <span class="q">{{ figure.question }}</span>
            <span class="n"
              ><span class="k">{{ group[figure.group] }}</span
              >{{ figure.mean }}</span
            >
            @if (figure.own !== null) {
              <span class="n"
                ><span class="k">{{ words.own }}</span
                >{{ figure.own }}</span
              >
            }
          </li>
        }
      </ul>
    }
    @if (item().reply.ask; as ask) {
      <p class="ask">{{ ask }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      justify-self: start;
      max-width: 100%;
      min-width: 0;
    }
    p {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .ask {
      font-weight: 650;
    }
    .quote {
      display: grid;
      gap: var(--space-1);
      margin: 0;
      padding: var(--space-2) var(--space-3);
      border-left: 3px solid var(--primary);
      border-radius: 0 var(--radius-control) var(--radius-control) 0;
      background: var(--paper-sunk);
    }
    blockquote {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    figcaption {
      color: var(--ink-3);
      font: var(--type-small);
    }
    .figures {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .figures li {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-1) var(--space-4);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }
    .q {
      flex: 1 1 12rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .n {
      display: inline-flex;
      align-items: baseline;
      gap: var(--space-2);
      font-variant-numeric: tabular-nums;
      font-weight: 650;
    }
    .k {
      color: var(--ink-3);
      font: var(--type-small);
    }
  `,
})
export class CoachReplyComponent {
  readonly item = input.required<CoachItem>();

  protected readonly words = COACH;
  protected readonly group = GROUP_LABEL;

  /** A fixed reply is Orbit's own copy of the words, whatever arrived. */
  protected readonly text = computed(() => {
    const { reply } = this.item();
    return reply.fixed === null ? reply.text : COACH_FIXED_TEXT[reply.fixed];
  });
}
