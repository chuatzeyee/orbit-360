import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  AnonymityAccountLineView,
  ReportGroup,
} from '@orbit360/contract';
import {
  IconComponent,
  IllustrationComponent,
  uniqueName,
} from '../../../shared/ui';
import { anonymityAccount } from './report-sentences';
import { MANAGER_IS_NAMED } from './stand-ins/anonymity-words';

/**
 * The short account of how anonymity works that every report carries, in
 * the words of the design and with the cycle's own minimum.
 * Where the layout sends the account's lines, they are drawn as sent,
 * in the template's labels; otherwise the client words it from the groups.
 */
@Component({
  selector: 'app-anonymity-account',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, IllustrationComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'id',
  },
  template: `
    <app-illustration class="art" name="anonymity-explainer" [size]="148" />
    <div class="words">
      <h2 class="title" [id]="id">How anonymity works in this report</h2>
      <ul role="list">
        @for (line of drawn(); track line.sentence) {
          <li>
            <span
              class="tile sm"
              [class]="line.named ? 't-royal' : 't-lavender'"
              ><app-icon
                [name]="line.named ? 'group-manager' : 'anonymity'"
                [size]="16"
            /></span>
            &ngsp;
            <p>{{ line.sentence }}</p>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-8);
      padding: var(--space-7) var(--space-8);
      background: var(--dawn), var(--paper-raised);
    }

    .title {
      margin-bottom: var(--space-4);
    }

    ul {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    p {
      font: var(--type-body);
      color: var(--ink-2);
      max-width: 64ch;
    }

    @media (max-width: 720px) {
      :host {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-4);
        padding: var(--card-pad);
      }

      // A smaller emblem on a phone, so the account itself is in view.
      .art {
        justify-self: center;
        zoom: 0.6;
      }

      li {
        align-items: flex-start;
      }

      p {
        font: var(--type-dense);
      }
    }
  `,
})
export class AnonymityAccountComponent {
  readonly groups = input.required<readonly ReportGroup[]>();
  /** The server's account, in the template's words; `null` to word it here from `groups`. */
  readonly lines = input<readonly AnonymityAccountLineView[] | null>(null);

  protected readonly id = uniqueName('anonymity');
  protected readonly drawn = computed(() => {
    const sent = this.lines();
    return sent !== null
      ? sent.map(({ sentence, identified }) => ({ sentence, named: identified }))
      : anonymityAccount(this.groups()).map((sentence) => ({
          sentence,
          named: sentence === MANAGER_IS_NAMED,
        }));
  });
}
