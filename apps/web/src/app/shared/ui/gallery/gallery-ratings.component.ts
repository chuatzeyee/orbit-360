import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { AvatarComponent, Who } from '../avatar/avatar.component';
import { ScaleComponent } from '../rating/scale.component';
import { SliderComponent } from '../rating/slider.component';
import { StarsComponent } from '../rating/stars.component';

const FREQUENCY = ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'];

/** Gallery: the three rating inputs in every state, and the matrix of a review session. */
@Component({
  selector: 'app-gallery-ratings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, StarsComponent, ScaleComponent, SliderComponent],
  template: `
    <section class="row" aria-labelledby="g-stars">
      <div class="m">
        <h2 class="side" id="g-stars">Stars</h2>
        <p class="small">One star means never, five means always.</p>
      </div>
      <div class="c">
        <div class="demos" data-demo="stars">
          <div class="demo">
            <p class="small">Not answered</p>
            <app-stars label="Listens to other views before settling on an approach." [min]="1" [max]="5" [valueWords]="frequency" [(value)]="first" />
          </div>
          <div class="demo">
            <p class="small">Chosen</p>
            <app-stars label="Shares what others need to know without being asked." [min]="1" [max]="5" [valueWords]="frequency" [(value)]="second" />
          </div>
          <div class="demo">
            <p class="small">Answer needed</p>
            <app-stars label="Gives credit to the people who did the work." [min]="1" [max]="5" [invalid]="true" />
          </div>
          <div class="demo">
            <p class="small">Read-only, once submitted</p>
            <app-stars label="Keeps commitments made to the team." [min]="1" [max]="5" [valueWords]="frequency" [value]="3" [readonly]="true" />
          </div>
          <div class="demo">
            <p class="small">A scale of 1 to 7</p>
            <app-stars label="Explains technical choices clearly." [min]="1" [max]="7" [value]="5" />
          </div>
        </div>
        <div class="demos" data-demo="stars-who">
          @for (person of people; track person.who) {
            <div class="demo">
              <app-stars
                [label]="person.name + '. Listens to other views before settling on an approach.'"
                [min]="1"
                [max]="5"
                [valueWords]="frequency"
                [person]="person.name"
                [who]="person.who"
                [value]="person.stars"
                [invalid]="person.stars === null"
              />
            </div>
          }
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-scale">
      <div class="m">
        <h2 class="side" id="g-scale">Numbered scale</h2>
        <p class="small">Square targets with the step's words; chosen is the wash, a 2-pixel deep border, a heavier numeral and a check badge.</p>
      </div>
      <div class="c">
        <div class="demos wide" data-demo="scales">
          <div class="demo">
            <p class="small">Not answered</p>
            <app-scale label="How likely are you to choose to work with this person on a demanding project?" [min]="1" [max]="10" [(value)]="third" />
          </div>
          <div class="demo">
            <p class="small">Chosen</p>
            <app-scale label="How likely are you to ask this person to review your work?" [min]="1" [max]="10" [value]="8" />
          </div>
          <div class="demo">
            <p class="small">Answer needed</p>
            <app-scale label="How likely are you to recommend this person as a mentor?" [min]="1" [max]="10" [invalid]="true" />
          </div>
          <div class="demo">
            <p class="small">Read-only, once submitted</p>
            <app-scale label="How confident are you in this person's estimates?" [min]="1" [max]="10" [value]="6" [readonly]="true" />
          </div>
          <div class="demo">
            <p class="small">A scale of 1 to 7</p>
            <app-scale label="How clearly does this person write?" [min]="1" [max]="7" [value]="5" />
          </div>
          <div class="demo">
            <p class="small">A scale of 1 to 5, in words</p>
            <app-scale label="Asks for help when it is needed." [min]="1" [max]="5" [valueWords]="frequency" [value]="4" />
          </div>
          <div class="demo">
            <p class="small">Eleven values, from 0</p>
            <app-scale label="How likely are you to work with this person again?" [min]="0" [max]="10" [value]="9" />
          </div>
          <div class="demo frame-tight" data-demo="scale-tight">
            <p class="small">In a narrow frame: in rows</p>
            <app-scale label="How well does this person plan?" [min]="1" [max]="10" [value]="7" />
          </div>
        </div>
        <div class="demos wide" data-demo="scales-who">
          @for (person of people; track person.who) {
            <div class="demo">
              <app-scale
                [label]="person.name + '. How likely are you to choose to work with this person on a demanding project?'"
                [min]="1"
                [max]="10"
                [person]="person.name"
                [who]="person.who"
                [value]="person.scale"
              />
            </div>
          }
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-matrix">
      <div class="m">
        <h2 class="side" id="g-matrix">Matrix of a review session</h2>
        <p class="small">The words once in a header row; one row a reviewee in their colour, round 48-pixel targets. Under 720 pixels each row stacks.</p>
      </div>
      <div class="c">
        <div class="card matrix" data-demo="matrix">
          <div class="mx-head" aria-hidden="true">
            <span></span>
            <span class="cols">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <span><b>{{ n }}</b>{{ frequency(n) }}</span>
              }
            </span>
          </div>
          @for (person of people.slice(0, 3); track person.who) {
            <div class="mx-row" [attr.data-who]="person.who">
              <span class="who"><app-avatar [name]="person.name" [who]="person.who" size="sm" />{{ person.name }}</span>
              <app-scale
                [label]="person.name + ', question 4'"
                [min]="1"
                [max]="5"
                [round]="true"
                [valueWords]="frequency"
                [person]="person.name"
                [who]="person.who"
                [value]="person.stars"
              />
            </div>
          }
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-slider">
      <div class="m"><h2 class="side" id="g-slider">Slider</h2></div>
      <div class="c">
        <div class="demos" data-demo="sliders">
          <div class="demo demo-wide">
            <p class="small">Not answered: no value until the first press</p>
            <app-slider
              label="How much of this person's work do you see?"
              [min]="1"
              [max]="20"
              minLabel="None of it"
              maxLabel="All of it"
              [(value)]="fourth"
            />
          </div>
          <div class="demo demo-wide">
            <p class="small">Chosen</p>
            <app-slider label="How demanding was the work you saw?" [min]="1" [max]="20" [value]="14" />
          </div>
          <div class="demo demo-wide">
            <p class="small">Answer needed</p>
            <app-slider label="How often did you work together?" [min]="0" [max]="100" [invalid]="true" />
          </div>
          <div class="demo demo-wide">
            <p class="small">Read-only, once submitted</p>
            <app-slider label="How confident are you in these answers?" [min]="0" [max]="100" [value]="72" [readonly]="true" />
          </div>
          <div class="demo demo-wide">
            <p class="small">In a reviewee's colour</p>
            <app-slider label="Lise Jo Hurst. How much of this person's work do you see?" [min]="1" [max]="20" person="Lise Jo Hurst" [who]="4" [value]="9" />
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .demos.wide {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr));
    }

    .matrix {
      padding: var(--space-4) 0;
    }

    .mx-head,
    .mx-row {
      display: grid;
      grid-template-columns: 200px minmax(0, 1fr);
      gap: var(--space-3);
      align-items: center;
      padding: 0 var(--card-pad);
    }

    .mx-head {
      padding-bottom: var(--space-2);
    }

    .mx-head .cols {
      display: grid;
      grid-template-columns: repeat(5, minmax(48px, 1fr));
      gap: var(--space-2);
      padding-right: 9px;
    }

    .mx-head .cols > span {
      display: grid;
      justify-items: center;
      gap: 2px;
      font: 600 0.75rem/1.2 var(--font-body);
      color: var(--ink-2);
    }

    .mx-head b {
      font: 700 0.8125rem/1 var(--font-body);
      color: var(--ink);
    }

    .mx-row {
      position: relative;
      padding-block: var(--space-2);
      border-top: var(--border-hair);
    }

    .mx-row::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 4px;
      border-radius: 0 4px 4px 0;
      background: var(--who);
    }

    .mx-row .who {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
    }

    .mx-row .cap {
      display: none;
    }

    @media (max-width: 720px) {
      .mx-head {
        display: none;
      }

      .mx-row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class GalleryRatingsComponent {
  protected readonly frequency = (value: number) => FREQUENCY[value - 1];
  protected readonly first = signal<number | null>(null);
  protected readonly second = signal<number | null>(4);
  protected readonly third = signal<number | null>(null);
  protected readonly fourth = signal<number | null>(null);

  // The fifth reviewee has no answer, to show an error told from that reviewee's rose.
  protected readonly people: readonly {
    name: string;
    who: Who;
    stars: number | null;
    scale: number | null;
  }[] = [
    { name: 'Tansy Wynn Lowe', who: 1, stars: 4, scale: 8 },
    { name: 'Rajesh Keswick', who: 2, stars: 3, scale: 7 },
    { name: 'Nurul Hartley', who: 3, stars: 5, scale: 10 },
    { name: 'Lise Jo Hurst', who: 4, stars: 4, scale: 5 },
    { name: 'Ada Yarrow', who: 5, stars: null, scale: 3 },
  ];
}
