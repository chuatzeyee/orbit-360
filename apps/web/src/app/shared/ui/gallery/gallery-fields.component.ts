import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { SwitchComponent } from '../choice/switch.component';
import { uniqueName } from '../choice/unique-name';
import { ErrorSummaryComponent, FieldError } from '../field/error-summary.component';
import { FIELD } from '../field/field-control.directive';
import { IconComponent } from '../icon/icon.component';
import { StarsComponent } from '../rating/stars.component';

// The opening of the summary, for one, two or three errors.
const COUNTED = ['One thing needs', 'Two things need', 'Three things need'];

/** Gallery: text input, text area, select, checkbox, radio buttons, switch, error summary (with a rating left unanswered). */
@Component({
  selector: 'app-gallery-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, SwitchComponent, ErrorSummaryComponent, IconComponent, StarsComponent],
  template: `
    <section class="row" aria-labelledby="g-input">
      <div class="m"><h2 class="side" id="g-input">Text input</h2></div>
      <div class="c">
        <div class="demos" data-demo="inputs">
          <div class="demo">
            <app-field label="Cycle name"><input appFieldControl type="text" placeholder="Year-end 360 review 2026" /></app-field>
          </div>
          <div class="demo">
            <app-field label="With a hint" hint="Reviewers see this name on My surveys.">
              <input appFieldControl type="text" value="Year-end 360 review 2026" />
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Required" [required]="true"><input appFieldControl type="text" /></app-field>
          </div>
          <div class="demo">
            <app-field label="Work email" icon="email">
              <input appFieldControl type="email" value="aster.selby@orbit360.example" />
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Job title" [optional]="true" hint="Shown under the name in reports.">
              <input appFieldControl type="text" />
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Disabled"><input appFieldControl type="text" value="Does not apply" disabled /></app-field>
          </div>
          <div class="demo">
            <app-field label="Read-only"><input appFieldControl type="text" value="Mid-year 360 review 2026" readonly /></app-field>
          </div>
          <div class="demo">
            <app-field label="Being checked" [checking]="true"><input appFieldControl type="text" value="kolbyjw" /></app-field>
          </div>
          <div class="demo">
            <app-field label="In error" error="Enter an end date on or after the start date." [required]="true">
              <input appFieldControl type="text" value="3 Nov 2026" />
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Dense, for an administrator form" class="dense"><input appFieldControl type="text" value="Engineering" /></app-field>
          </div>
          <div class="demo">
            <app-field label="With an action inside">
              <input appFieldControl [type]="shown() ? 'text' : 'password'" value="correct horse" autocomplete="off" />
              <button type="button" class="link" [attr.aria-pressed]="shown()" (click)="shown.set(!shown())">
                {{ shown() ? 'Hide' : 'Show' }}<span class="vh"> password</span>
              </button>
            </app-field>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-textarea">
      <div class="m"><h2 class="side" id="g-textarea">Text area</h2></div>
      <div class="c">
        <app-field label="Your comment about Tansy Wynn Lowe" [wordCountOf]="comment()" data-demo="textarea">
          <textarea appFieldControl [value]="comment()" (input)="comment.set($any($event.target).value)"></textarea>
        </app-field>
        <div class="demos">
          <div class="demo">
            <app-field label="In error" error="Write a comment, or leave the question and come back to it." wordCountOf="">
              <textarea appFieldControl></textarea>
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Disabled"><textarea appFieldControl disabled>Does not apply.</textarea></app-field>
          </div>
          <div class="demo">
            <app-field label="Being checked" [checking]="true">
              <textarea appFieldControl>Explains technical choices clearly.</textarea>
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Read-only" hint="Submitted 26 Nov 2026, 10:47.">
              <textarea appFieldControl readonly>Explains the reasoning behind a design, not only the decision.</textarea>
            </app-field>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-select">
      <div class="m"><h2 class="side" id="g-select">Select</h2></div>
      <div class="c">
        <div class="demos" data-demo="selects">
          <div class="demo">
            <app-field label="Survey version">
              <select appFieldControl>
                <option>Version 2, published 3 Nov 2026</option>
                <option>Version 1, published 12 May 2026</option>
              </select>
            </app-field>
          </div>
          <div class="demo">
            <app-field label="In error" error="Choose the rater group for this reviewer.">
              <select appFieldControl>
                <option value="">Choose a rater group</option>
                <option>Manager</option>
                <option>Peer</option>
                <option>Direct report</option>
              </select>
            </app-field>
          </div>
          <div class="demo">
            <app-field label="Disabled">
              <select appFieldControl disabled><option>Version 2</option></select>
            </app-field>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-check">
      <div class="m"><h2 class="side" id="g-check">Checkbox</h2></div>
      <div class="c">
        <div class="demos" data-demo="checkboxes">
          <div class="demo">
            <label class="check"><input type="checkbox" /> Unchecked</label>
            <label class="check"><input type="checkbox" checked /> Checked</label>
            <label class="check"><input type="checkbox" [indeterminate]="true" /> Indeterminate</label>
          </div>
          <div class="demo">
            <label class="check"><input type="checkbox" disabled /> Disabled</label>
            <label class="check"><input type="checkbox" disabled checked /> Disabled, checked</label>
          </div>
          <div class="demo">
            <fieldset class="choices invalid" aria-describedby="g-check-error">
              <legend>Rater groups in this cycle</legend>
              <label class="check"><input type="checkbox" aria-invalid="true" /> Peers</label>
              <label class="check"><input type="checkbox" aria-invalid="true" /> Direct reports</label>
            </fieldset>
            <p class="field-error" id="g-check-error">
              <app-icon name="warning" [size]="16" />
              Choose at least one rater group.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-radio">
      <div class="m"><h2 class="side" id="g-radio">Radio buttons</h2></div>
      <div class="c">
        <div class="demos" data-demo="radios">
          <div class="demo">
            <fieldset class="choices">
              <legend>How sections are shown</legend>
              <label class="check"><input type="radio" [name]="groups[0]" checked /> One section at a time</label>
              <label class="check"><input type="radio" [name]="groups[0]" /> All on one page</label>
            </fieldset>
          </div>
          <div class="demo">
            <fieldset class="choices">
              <legend>How a rating is shown</legend>
              <label class="check"><input type="radio" [name]="groups[1]" /> Stars</label>
              <label class="check"><input type="radio" [name]="groups[1]" /> Numbered buttons</label>
              <label class="check"><input type="radio" [name]="groups[1]" /> Slider</label>
            </fieldset>
          </div>
          <div class="demo">
            <fieldset class="choices">
              <legend>Disabled</legend>
              <label class="check"><input type="radio" [name]="groups[2]" disabled checked /> CSV</label>
              <label class="check"><input type="radio" [name]="groups[2]" disabled /> XLSX</label>
            </fieldset>
          </div>
          <div class="demo">
            <fieldset class="choices invalid" role="radiogroup" aria-invalid="true" aria-describedby="g-radio-error">
              <legend>In error</legend>
              <label class="check"><input type="radio" [name]="groups[3]" /> CSV</label>
              <label class="check"><input type="radio" [name]="groups[3]" /> XLSX</label>
            </fieldset>
            <p class="field-error" id="g-radio-error">
              <app-icon name="warning" [size]="16" />
              Choose the format of the file.
            </p>
          </div>
          <div class="demo" data-who="3">
            <fieldset class="choices">
              <legend>In a reviewee's column: Nurul Hartley</legend>
              <label class="check"><input type="radio" [name]="groups[4]" checked /> Agrees</label>
              <label class="check"><input type="radio" [name]="groups[4]" /> Disagrees</label>
            </fieldset>
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-switch">
      <div class="m"><h2 class="side" id="g-switch">Switch</h2></div>
      <div class="c">
        <div class="demos" data-demo="switches">
          <div class="demo"><app-switch label="Off, and can be changed" [(checked)]="first" /></div>
          <div class="demo"><app-switch label="On" [(checked)]="second" /></div>
          <div class="demo"><app-switch label="Disabled" [disabled]="true" /></div>
          <div class="demo"><app-switch label="Being saved" [checked]="true" [busy]="true" /></div>
          <div class="demo">
            <app-switch label="In error" error="The setting was not saved. Try again." />
          </div>
        </div>
      </div>
    </section>

    <section class="row" aria-labelledby="g-summary">
      <div class="m">
        <h2 class="side" id="g-summary">Error summary</h2>
        <p class="small">Errors appear when the person tries to move on, not while they type.</p>
      </div>
      <div class="c" data-demo="summary">
        <app-field label="Cycle name" [required]="true" [error]="errorFor(name)">
          <input appFieldControl type="text" #name />
        </app-field>
        <app-field label="Ends" hint="For example, 4 Dec 2026." [required]="true" [error]="errorFor(ends)">
          <input appFieldControl type="text" #ends />
        </app-field>
        <div class="demo" data-demo="summary-rating">
          <p>Listens to other views before settling on an approach.</p>
          <app-stars
            fieldId="g-summary-rating"
            label="Listens to other views before settling on an approach."
            [min]="1"
            [max]="5"
            [invalid]="tried()"
            [(value)]="rating"
          />
        </div>
        <div class="demo">
          <app-error-summary [heading]="summaryHeading()" [errors]="errors()" />
        </div>
        <div class="demo line">
          <button type="button" class="btn primary" data-demo="summary-continue" (click)="check(name, ends)">
            Continue to rater groups
          </button>
        </div>
      </div>
    </section>
  `,
})
export class GalleryFieldsComponent {
  protected readonly shown = signal(false);
  protected readonly comment = signal(
    'Explains the reasoning behind a design, not only the decision, so the rest of the team can build on it.',
  );
  protected readonly first = signal(false);
  protected readonly second = signal(true);
  protected readonly groups = Array.from({ length: 5 }, () => uniqueName('gallery-choice'));
  protected readonly errors = signal<readonly FieldError[]>([]);
  protected readonly rating = signal<number | null>(null);
  /** The person has tried to move on: only then is a missing answer an error. */
  protected readonly tried = signal(false);
  protected readonly summaryHeading = computed(
    () => `${COUNTED[this.errors().length - 1]} correcting before you continue.`,
  );

  protected errorFor(control: HTMLInputElement): string {
    return this.errors().find((error) => error.fieldId === control.id)?.message ?? '';
  }

  /** What a screen does when the person tries to move on: collect the errors, then show them. */
  protected check(name: HTMLInputElement, ends: HTMLInputElement): void {
    const found: FieldError[] = [];
    if (!name.value.trim()) found.push({ fieldId: name.id, message: 'Enter a name for the cycle.' });
    if (!ends.value.trim()) {
      found.push({ fieldId: ends.id, message: 'Enter the date on which the cycle ends.' });
    }
    if (this.rating() === null) {
      found.push({ fieldId: 'g-summary-rating', message: 'Rate how this person listens to other views.' });
    }
    this.tried.set(true);
    this.errors.set(found);
  }
}
