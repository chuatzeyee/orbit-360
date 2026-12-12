import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ServiceLimits } from '@orbit360/contract';

/** The rows of the table, each a ceiling in words a person would use. */
export function limitRows(
  limits: ServiceLimits,
): readonly { readonly what: string; readonly allowed: string }[] {
  return [
    { what: 'People in an organisation', allowed: `${limits.people}` },
    { what: 'Entries in the organisation list', allowed: `${limits.orgUnits}` },
    { what: 'Surveys', allowed: `${limits.surveys}` },
    {
      what: 'Cycles',
      allowed: `${limits.cycles}, with ${limits.openCycles} open at once`,
    },
    { what: 'Reviewees in a cycle', allowed: `${limits.ratees}` },
    { what: 'Assignments in a cycle', allowed: `${limits.assignments}` },
    { what: 'Data of an organisation', allowed: `${limits.megabytes} MB` },
    {
      what: 'Organisations for one account',
      allowed: `${limits.organisationsPerAccount}, and ${limits.registrationsPer30Days} registered in 30 days`,
    },
    {
      what: 'Organisations on the whole service',
      allowed: `${limits.organisationsInAll}, with ${limits.registrationsPerDay} new a day`,
    },
    {
      what: 'Registration stops when the whole service holds',
      allowed: `${limits.serviceMegabytes} MB`,
    },
    { what: 'Restoring lost data', allowed: 'Not possible' },
  ];
}

/**
 * What the free service allows, as a small table: the ceilings of an
 * organisation, of an account and of the service as a whole, as whoever
 * draws it was given them. Where they are not known nothing is drawn: a
 * figure nobody answered for is not shown. It says that lost data cannot
 * be restored, because that is a fact of the free service like any other.
 */
@Component({
  selector: 'app-service-limits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows(); as rows) {
    <table>
      <caption>
        What the free service allows
      </caption>
      <tbody>
        @for (row of rows; track row.what) {
          <tr>
            <th scope="row">{{ row.what }}</th>
            <td>{{ row.allowed }}</td>
          </tr>
        }
      </tbody>
    </table>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font: var(--type-small);
    }
    caption {
      padding-bottom: var(--space-2);
      text-align: start;
      color: var(--ink);
      font-weight: 600;
    }
    th,
    td {
      padding: var(--space-2) 0;
      border-top: var(--border-hair);
      vertical-align: top;
    }
    th {
      padding-right: var(--space-4);
      text-align: start;
      font-weight: 400;
      color: var(--ink-2);
    }
    td {
      text-align: end;
      color: var(--ink);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ServiceLimitsComponent {
  /** The ceilings to show: the platform's own answer, or nothing where there is none. */
  readonly limits = input<ServiceLimits | null>(null);

  protected readonly rows = computed(() => {
    const limits = this.limits();
    return limits ? limitRows(limits) : null;
  });
}
