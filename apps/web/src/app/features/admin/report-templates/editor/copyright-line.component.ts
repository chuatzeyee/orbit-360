import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  RBL_LIMITS,
  type DefinitionProblem,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { FIELD } from '../../../../shared/ui';
import { problemsAt } from './problems';

/**
 * *Copyright line*: the one line the template's reports carry
 * at the foot of every page, or none. One setting for the whole template. A definition
 * written before an earlier decision has no such field: the line its reports carry is shown (`asRead`),
 * and the definition is left as it is until the administrator changes the line.
 */
@Component({
  selector: 'app-copyright-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  templateUrl: './copyright-line.component.html',
  styleUrl: './settings.scss',
})
export class CopyrightLineComponent {
  readonly definition = input.required<ReportTemplateDefinition>();
  /** The line as reports read it, for a definition without the field; `null` for none. */
  readonly asRead = input<string | null>(null);
  readonly problems = input<readonly DefinitionProblem[]>([]);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly max = RBL_LIMITS.copyrightLineLength;

  protected readonly shown = computed(() => {
    const { copyrightLine } = this.definition();
    return (copyrightLine !== undefined ? copyrightLine : this.asRead()) ?? '';
  });

  /** What stands in the field as it is typed, for the count alone. */
  protected readonly typed = linkedSignal(() => this.shown());

  protected readonly error = computed(() =>
    problemsAt(this.problems(), 'copyrightLine').join(' '),
  );

  /** Taken when the field is left, so that a space typed between two words is not trimmed away under the cursor. */
  protected set(value: string): void {
    const line = value.trim();
    if (line !== this.shown()) {
      this.changed.emit({
        ...this.definition(),
        copyrightLine: line === '' ? null : line,
      });
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
