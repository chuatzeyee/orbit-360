import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { AGREEMENT_VERSIONS } from '@orbit360/contract';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SkeletonComponent,
} from '../../../shared/ui';
import { DataProtectionApi } from '../../data-protection/data-protection.api';
import { DATA_PROTECTION } from '../../data-protection/data-protection.words';
import { LateDirective } from '../motion/late.directive';
import { SetupStore } from '../setup.store';
import { saidOf } from '../setup.words';
import type { WizardStep } from './wizard-step';

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What an organisation still owes under data protection: the agreement now
 * in force, where it has not been accepted, and who answers for personal
 * data. Nothing can be added to an organisation that has not accepted, so
 * it is settled here, before the first person.
 */
@Component({
  selector: 'app-setup-protection',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SkeletonComponent,
    LateDirective,
  ],
  template: `
    <div class="vis">
      <div class="guard" aria-hidden="true" data-in="clasp">
        <svg class="wz-clasp" viewBox="0 0 100 100" focusable="false">
          <path d="M44 9 A42 42 0 0 0 44 91" />
        </svg>
        <svg class="wz-clasp" viewBox="0 0 100 100" focusable="false">
          <path d="M56 9 A42 42 0 0 1 56 91" />
        </svg>
        <i class="inner"></i>
        <span class="wz-guarded"><app-icon name="shield" [size]="28" /></span>
      </div>
    </div>
    <div class="fields" [appLate]="held() !== null">
    @if (held(); as held) {
      @if (held.needsAgreement) {
        <fieldset class="agree" data-in="rise" data-o="2" data-testid="setup-agreement">
          <legend class="vh">Agreement</legend>
          <label class="check">
            <input
              type="checkbox"
              name="in-singapore"
              [checked]="inSingapore()"
              (change)="inSingapore.set(checked($event))"
            />
            <span>{{ words.inSingapore }}</span>
          </label>
          <label class="check">
            <input
              type="checkbox"
              name="agree"
              [checked]="agreed()"
              (change)="agreed.set(checked($event))"
            />
            <span
              >I accept the
              <a routerLink="/platform/terms" target="_blank">terms</a>
              and the
              <a routerLink="/platform/agreement" target="_blank"
                >data processing agreement</a
              ></span
            >
          </label>
          @if (errors().agree; as problem) {
            <p class="said"><app-icon name="warning" [size]="16" />{{ problem }}</p>
          }
        </fieldset>
      }
      <div class="pair" data-in="rise" data-o="3">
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
            inputmode="email"
            [attr.maxlength]="limits.email"
            [value]="email()"
            (input)="email.set(valueOf($event))"
          />
        </app-field>
      </div>
      <div class="pair" data-in="rise" data-o="4">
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
        <app-field [label]="words.retention">
          <select appFieldControl name="retention" (change)="chosen($event)">
            @for (choice of choices; track choice) {
              <option [value]="choice" [selected]="choice === months()">
                {{ choice }} months
              </option>
            }
          </select>
        </app-field>
      </div>
    } @else if (!said()) {
      <app-skeleton label="Loading data protection" [lines]="4" />
    }
    @if (said(); as said) {
      <p class="said" role="alert">
        <app-icon name="warning" [size]="16" />{{ said }}
      </p>
    }
    </div>
  `,
  styleUrl: './step.scss',
  styles: `
    /* What is kept safe, and the two arcs that close on it. */
    .guard {
      position: relative;
      display: grid;
      place-items: center;
      width: 96px;
      height: 96px;
    }
    .wz-clasp {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .wz-clasp path {
      fill: none;
      stroke: var(--hue);
      stroke-width: 7;
      stroke-linecap: round;
    }
    .wz-clasp + .wz-clasp path {
      stroke: var(--hue-deep);
    }
    .inner {
      position: absolute;
      inset: 20%;
      border: 1.5px solid var(--hue);
      border-radius: 50%;
      opacity: 0.4;
    }
    .wz-guarded {
      position: relative;
      display: grid;
      color: var(--hue-deep);
    }
    @media (min-width: 901px) {
      .guard {
        width: 200px;
        height: 200px;
      }
      .wz-guarded {
        transform: scale(1.8);
      }
    }
    .agree {
      display: grid;
      gap: var(--space-1);
      padding: var(--space-2) var(--space-4);
      border: var(--border-hair);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
    }
    .check {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: var(--target-min);
      cursor: pointer;
    }
    .check input {
      flex: none;
      width: 20px;
      height: 20px;
      accent-color: var(--royal);
    }
  `,
})
export class ProtectionStepComponent implements WizardStep {
  private readonly api = inject(DataProtectionApi);
  private readonly store = inject(SetupStore);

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
  protected readonly inSingapore = signal(false);
  protected readonly agreed = signal(false);
  protected readonly errors = signal<{
    name?: string;
    email?: string;
    agree?: string;
  }>({});
  protected readonly said = signal('');
  readonly busy = signal(false);
  /** There is always something to carry on with once it is read: an officer is named, or the fields are there to name one. */
  readonly ready = computed(() => this.held() !== null);

  private readonly changed = computed(() => {
    const held = this.held();
    return (
      !!held &&
      (this.name().trim() !== (held.officer?.name ?? '') ||
        this.email().trim() !== (held.officer?.email ?? '') ||
        this.phone().trim() !== (held.officer?.phone ?? '') ||
        this.months() !== held.retentionMonths)
    );
  });

  constructor() {
    void firstValueFrom(this.api.read()).then(
      (held) => this.take(held),
      (error: unknown) => this.said.set(saidOf(error)),
    );
  }

  private take(held: DataProtection): void {
    this.held.set(held);
    this.name.set(held.officer?.name ?? '');
    this.email.set(held.officer?.email ?? '');
    this.phone.set(held.officer?.phone ?? '');
    this.months.set(held.retentionMonths);
    this.store.note({
      hasOfficer: held.officer !== null,
      agreed: !held.needsAgreement,
    });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected chosen(event: Event): void {
    const months = Number((event.target as HTMLSelectElement).value);
    if (isRetentionMonths(months)) {
      this.months.set(months);
    }
  }

  async carryOn(): Promise<boolean> {
    const held = this.held();
    if (!held) {
      return false;
    }
    if (!this.changed() && held.officer && !held.needsAgreement) {
      return true;
    }
    const name = this.name().trim();
    const email = this.email().trim();
    const errors = {
      ...(held.needsAgreement && !(this.inSingapore() && this.agreed())
        ? { agree: 'Tick both boxes to carry on' }
        : {}),
      ...(name === '' ? { name: 'Enter who answers for personal data' } : {}),
      ...(EMAIL_SHAPE.test(email) ? {} : { email: 'Enter an e-mail address' }),
    };
    this.errors.set(errors);
    this.said.set('');
    if (Object.keys(errors).length > 0) {
      return false;
    }
    this.busy.set(true);
    try {
      let now = held;
      if (now.needsAgreement) {
        now = await firstValueFrom(
          this.api.acceptAgreement({
            inSingapore: true,
            terms: AGREEMENT_VERSIONS.terms,
            dpa: AGREEMENT_VERSIONS.dpa,
          }),
        );
        this.held.set(now);
        this.store.note({ agreed: !now.needsAgreement });
      }
      if (this.changed() || !now.officer) {
        const phone = this.phone().trim();
        now = await firstValueFrom(
          this.api.save({
            officer: { name, email, ...(phone ? { phone } : {}) },
            retentionMonths: this.months(),
            editCounter: now.editCounter,
          }),
        );
      }
      this.take(now);
      return true;
    } catch (error) {
      this.said.set(saidOf(error));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
