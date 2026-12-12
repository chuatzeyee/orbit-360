import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  OFFICER_EMAIL_MAX,
  OFFICER_NAME_MAX,
  OFFICER_PHONE_MAX,
  RETENTION_CHOICES,
  RETENTION_DEFAULT,
  isRetentionMonths,
  type DataProtection,
  type RetentionMonths,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import {
  BusyDirective,
  CardComponent,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
} from '../../shared/ui';
import { CoachSettingsComponent } from './coach-settings.component';
import { DataProtectionApi } from './data-protection.api';
import { DATA_PROTECTION } from './data-protection.words';

/**
 * The organisation's data protection officer and how long closed cycles are
 * kept, as a super administrator sets them: one card of Organisation
 * settings with a save of its own. The officer is shown to every member.
 */
@Component({
  selector: 'app-data-protection-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BusyDirective,
    CardComponent,
    CoachSettingsComponent,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
  ],
  template: `
    <app-card [heading]="words.title" icon="shield" [loading]="held() === null">
      <form class="form" novalidate (submit)="save($event)">
        <app-field [label]="words.officerName" [error]="errors().name ?? ''">
          <input
            appFieldControl
            name="officer-name"
            autocomplete="off"
            [attr.maxlength]="limits.name"
            [value]="name()"
            (input)="name.set(valueOf($event))"
          />
        </app-field>
        <app-field [label]="words.officerEmail" [error]="errors().email ?? ''">
          <input
            appFieldControl
            type="email"
            name="officer-email"
            autocomplete="off"
            [attr.maxlength]="limits.email"
            [value]="email()"
            (input)="email.set(valueOf($event))"
          />
        </app-field>
        <app-field [label]="words.officerPhone" [optional]="true">
          <input
            appFieldControl
            type="tel"
            name="officer-phone"
            autocomplete="off"
            [attr.maxlength]="limits.phone"
            [value]="phone()"
            (input)="phone.set(valueOf($event))"
          />
        </app-field>
        <app-field [label]="words.retention" [hint]="words.retentionRule">
          <select appFieldControl name="retention" (change)="chosen($event)">
            @for (choice of choices; track choice) {
              <option [value]="choice" [selected]="choice === months()">
                {{ choice }} months
              </option>
            }
          </select>
        </app-field>
        @if (notice(); as notice) {
          <p class="said" [attr.role]="saved() ? 'status' : 'alert'">
            <app-icon [name]="saved() ? 'check' : 'warning'" [size]="16" />{{
              notice
            }}
          </p>
        }
        <div>
          <button type="submit" class="btn primary" [appBusy]="busy()">
            {{ words.saveSettings }}
          </button>
        </div>
      </form>
    </app-card>
    <app-coach-settings />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--gap, var(--space-5));
    }
    .form {
      display: grid;
      gap: var(--space-5);
    }
    .said {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      font: var(--type-small);
    }
  `,
})
export class DataProtectionSettingsComponent {
  private readonly api = inject(DataProtectionApi);

  protected readonly words = DATA_PROTECTION;
  protected readonly choices = RETENTION_CHOICES;
  protected readonly limits = {
    name: OFFICER_NAME_MAX,
    email: OFFICER_EMAIL_MAX,
    phone: OFFICER_PHONE_MAX,
  };

  protected readonly held = signal<DataProtection | null>(null);
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly months = signal<RetentionMonths>(RETENTION_DEFAULT);
  protected readonly errors = signal<{ name?: string; email?: string }>({});
  protected readonly notice = signal('');
  protected readonly saved = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    void firstValueFrom(this.api.read()).then(
      (held) => this.take(held),
      () => this.notice.set(DATA_PROTECTION.loadFailed),
    );
  }

  private take(held: DataProtection): void {
    this.held.set(held);
    this.name.set(held.officer?.name ?? '');
    this.email.set(held.officer?.email ?? '');
    this.phone.set(held.officer?.phone ?? '');
    this.months.set(held.retentionMonths);
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected chosen(event: Event): void {
    const months = Number((event.target as HTMLSelectElement).value);
    if (isRetentionMonths(months)) {
      this.months.set(months);
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const held = this.held();
    if (!held || this.busy()) {
      return;
    }
    const name = this.name().trim();
    const email = this.email().trim();
    const errors = {
      ...(name === '' ? { name: 'Enter who answers for personal data' } : {}),
      ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? {}
        : { email: 'Enter an e-mail address' }),
    };
    this.errors.set(errors);
    this.notice.set('');
    this.saved.set(false);
    if (Object.keys(errors).length > 0) {
      return;
    }
    this.busy.set(true);
    try {
      const phone = this.phone().trim();
      this.take(
        await firstValueFrom(
          this.api.save({
            officer: { name, email, ...(phone ? { phone } : {}) },
            retentionMonths: this.months(),
            editCounter: held.editCounter,
          }),
        ),
      );
      this.saved.set(true);
      this.notice.set(DATA_PROTECTION.saved);
    } catch (thrown) {
      const message = (thrown as { message?: unknown } | null)?.message;
      this.notice.set(
        typeof message === 'string' && message !== ''
          ? message
          : DATA_PROTECTION.failed,
      );
    } finally {
      this.busy.set(false);
    }
  }
}
