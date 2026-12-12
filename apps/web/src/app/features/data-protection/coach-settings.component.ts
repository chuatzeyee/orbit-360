import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  COACH_METER_BANDS,
  COACH_SUPPORT_CONTACT_MAX,
  type CoachMeter,
  type CoachSettings,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { CoachAdminApi } from '../../core/coach/coach-admin.api';
import {
  BusyDirective,
  CardComponent,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
} from '../../shared/ui';

/** The fixed words of the organisation's switch. Labels, one legal notice and the errors. */
export const COACH_SETTINGS = {
  title: 'AI coach',
  on: 'On for this organisation',
  contact: 'Support contact',
  save: 'Save AI coach',
  saved: 'Saved',
  failed: 'That could not be done. Try again in a moment',
  contactMissing: 'Enter a support contact',
  meter: 'Coach use yesterday',
  serviceLimit: 'The service reached its limit yesterday',
  sent: (name: string, places: string): string =>
    `Readers who open the coach send their own report and their messages to ${name} in ${places}. The reader’s name and their manager’s are taken out. A name typed inside a comment is sent as typed`,
} as const;

/**
 * The AI coach for the organisation, as a super administrator sets it: one
 * switch, the support contact a reader in distress is shown, and how much of
 * the organisation's daily allowance was used yesterday, as four segments.
 *
 * Nothing is drawn until the operator has made the coach available to this
 * organisation: no teaser, no disabled switch. The meter is yesterday's and
 * coarse by design, so it cannot show who opened the coach or for how long.
 */
@Component({
  selector: 'app-coach-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BusyDirective,
    CardComponent,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
  ],
  template: `
    @if (shown()) {
      <app-card [heading]="words.title" icon="comment" data-testid="coach-settings">
        <form class="form" novalidate (submit)="save($event)">
          <label class="turn">
            <input
              type="checkbox"
              role="switch"
              name="coach-on"
              [checked]="on()"
              (change)="on.set(checkedOf($event))"
            />
            <span class="track" aria-hidden="true"></span>
            <span>{{ words.on }}</span>
          </label>
          <p class="legal">{{ sent() }}</p>
          <app-field [label]="words.contact" [error]="error()">
            <input
              appFieldControl
              name="coach-contact"
              autocomplete="off"
              [attr.maxlength]="contactMax"
              [value]="contact()"
              (input)="contact.set(valueOf($event))"
            />
          </app-field>
          @if (notice(); as notice) {
            <p class="said" [attr.role]="saved() ? 'status' : 'alert'">
              <app-icon [name]="saved() ? 'check' : 'warning'" [size]="16" />{{ notice }}
            </p>
          }
          <div>
            <button type="submit" class="btn primary" [appBusy]="busy()">
              {{ words.save }}
            </button>
          </div>
        </form>
        @if (bands(); as meter) {
          <div class="use" data-testid="coach-meter">
            <span class="k" id="coach-meter-label">{{ words.meter }}</span>
            <span
              class="segments"
              role="meter"
              aria-labelledby="coach-meter-label"
              aria-valuemin="0"
              aria-valuemax="4"
              [attr.aria-valuenow]="meter.band"
            >
              @for (segment of segments; track segment) {
                <i [class.full]="segment <= meter.band"></i>
              }
            </span>
            @if (meter.serviceLimitReached) {
              <span class="pill t-amber">{{ words.serviceLimit }}</span>
            }
          </div>
        }
      </app-card>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:empty {
      display: none;
    }
    .form {
      display: grid;
      gap: var(--space-5);
    }
    .turn {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 44px;
      font-weight: 650;
      white-space: nowrap;
      cursor: pointer;
    }
    .turn input {
      position: absolute;
      width: 44px;
      height: 44px;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .track {
      position: relative;
      flex: none;
      width: 44px;
      height: 26px;
      border-radius: 999px;
      background: var(--rule-strong, var(--ink-3));
      transition: background 0.15s var(--ease, ease);
    }
    .track::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: var(--paper-raised);
      transition: transform 0.15s var(--ease, ease);
    }
    input:checked + .track {
      background: var(--primary);
    }
    input:checked + .track::after {
      transform: translateX(18px);
    }
    input:focus-visible + .track {
      outline: var(--focus-width, 2px) solid var(--focus, var(--primary));
      outline-offset: var(--focus-offset, 2px);
    }
    .legal {
      margin: 0;
      color: var(--ink-2);
    }
    .said {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      font: var(--type-small);
    }
    .use {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      margin-top: var(--space-5);
      padding-top: var(--space-4);
      border-top: var(--border-hair);
    }
    .k {
      color: var(--ink-3);
      font: var(--type-small);
      font-weight: 650;
    }
    .segments {
      display: inline-flex;
      gap: 4px;
    }
    .segments i {
      width: 28px;
      height: 8px;
      border-radius: 4px;
      background: var(--paper-sunk-2, var(--paper-sunk));
    }
    .segments i.full {
      background: var(--primary);
    }
  `,
})
export class CoachSettingsComponent {
  private readonly api = inject(CoachAdminApi);

  protected readonly words = COACH_SETTINGS;
  protected readonly contactMax = COACH_SUPPORT_CONTACT_MAX;
  /** The four quarters of the day's allowance. */
  protected readonly segments = COACH_METER_BANDS.filter((band) => band > 0);

  protected readonly held = signal<CoachSettings | null>(null);
  protected readonly meter = signal<CoachMeter | null>(null);
  protected readonly on = signal(false);
  protected readonly contact = signal('');
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly saved = signal(false);
  protected readonly busy = signal(false);

  /** Drawn where the operator runs the coach and has made it available here, and while it is on, so that it can be switched off. */
  protected readonly shown = computed(() => {
    const held = this.held();
    return held !== null && ((held.available && held.allowed) || held.on);
  });

  /** The meter where there is a band to show: none where too few people could have used the coach. */
  protected readonly bands = computed(() => {
    const meter = this.meter();
    // Nothing to measure while the coach is off: no empty meter.
    return meter !== null && meter.band !== null && this.held()?.on === true
      ? { band: meter.band, serviceLimitReached: meter.serviceLimitReached }
      : null;
  });

  protected readonly sent = computed(() => {
    const held = this.held();
    return COACH_SETTINGS.sent(
      held?.providerName ?? '',
      held?.providerPlaces ?? '',
    );
  });

  constructor() {
    // A refusal here means the caller is not a super administrator, or the
    // server has no coach: either way nothing is drawn and nothing is said.
    void firstValueFrom(this.api.settings()).then(
      (held) => {
        this.take(held);
        if ((held.available && held.allowed) || held.on) {
          void firstValueFrom(this.api.meter()).then(
            (meter) => this.meter.set(meter),
            () => this.meter.set(null),
          );
        }
      },
      () => this.held.set(null),
    );
  }

  private take(held: CoachSettings): void {
    this.held.set(held);
    this.on.set(held.on);
    this.contact.set(held.supportContact ?? '');
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checkedOf(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const held = this.held();
    if (!held || this.busy()) {
      return;
    }
    const contact = this.contact().trim();
    this.notice.set('');
    this.saved.set(false);
    // A reader in distress is shown this contact: the coach is not switched on without one.
    this.error.set(this.on() && contact === '' ? COACH_SETTINGS.contactMissing : '');
    if (this.error() !== '') {
      return;
    }
    this.busy.set(true);
    try {
      this.take(
        await firstValueFrom(
          this.api.save({
            on: this.on(),
            supportContact: contact === '' ? null : contact,
            editCounter: held.editCounter,
          }),
        ),
      );
      this.saved.set(true);
      this.notice.set(COACH_SETTINGS.saved);
    } catch (thrown) {
      const message = (thrown as { message?: unknown } | null)?.message;
      this.notice.set(
        typeof message === 'string' && message !== ''
          ? message
          : COACH_SETTINGS.failed,
      );
    } finally {
      this.busy.set(false);
    }
  }
}
