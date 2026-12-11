import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import type { RichTextDocument, SitePolicyKind } from '@orbit360/contract';
import { AppDatePipe, IconComponent, SkeletonComponent } from '../../shared/ui';
import { RichTextComponent } from '../../shared/ui/rich-text/rich-text.component';
import { ORBIT_DPA } from '../../platform/legal/dpa';
import { orbitPrivacy } from '../../platform/legal/privacy';
import { ORBIT_TERMS } from '../../platform/legal/terms';
import { can } from '../backend/capabilities';
import { HERE } from '../tenant/here';
import { ServiceStatusStore } from './service-status.store';
import { SiteSettingsLoader, SiteSettingsStore } from './site-settings.store';

/** The two policy pages: the name each is read under. */
export const POLICY_PAGE_TITLES: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'Privacy policy',
  termsOfUse: 'Terms of use',
};

/** Orbit's own two documents: the same two kinds, about the instance instead of a workspace. */
export const ORBIT_PAGE_TITLES: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'Orbit privacy',
  termsOfUse: 'Orbit terms',
};

/** The name of the agreement between an organisation and the operator. */
export const ORBIT_AGREEMENT_TITLE = 'Orbit data processing agreement';

const UNWRITTEN: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'The privacy policy has not been written yet.',
  termsOfUse: 'The terms of use have not been written yet.',
};

const hasWords = (document: RichTextDocument): boolean =>
  JSON.stringify(document).includes('"text":"');

/**
 * A policy as anybody reads it, signed in or not: its name, whose it is,
 * when it was last updated, and its words at a reading width. A policy
 * nobody has written says so; it is never an empty page.
 */
@Component({
  selector: 'app-policy-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IconComponent, SkeletonComponent, RichTextComponent],
  template: `
    <div class="row">
      <article class="c span policy" aria-labelledby="policy-title">
        <header class="head">
          @if (own()) {
            <p class="owner">Orbit</p>
          } @else if (settings(); as settings) {
            <p class="owner">{{ settings.companyName }}</p>
          }
          <h1 class="title" id="policy-title">{{ title() }}</h1>
          @if (found(); as found) {
            @if (found.updatedAt && !empty()) {
              <p class="updated">
                Last updated {{ found.updatedAt | appDate }}
              </p>
            }
          }
          @if (contact(); as shown) {
            <dl class="contact" data-testid="operator-contact">
              <dt>Data Protection Officer</dt>
              @if (shown.of; as operator) {
                <dd>
                  {{ operator.name }},
                  <a [href]="'mailto:' + operator.email">{{
                    operator.email
                  }}</a>
                </dd>
              } @else {
                <dd>Registration is closed until a contact is published here</dd>
              }
            </dl>
          }
        </header>

        @if (found(); as found) {
          @if (empty()) {
            <p class="unwritten">
              <app-icon name="info" [size]="18" />
              <span>{{ unwritten() }}</span>
            </p>
          } @else {
            <app-rich-text class="words" [document]="found.content" />
          }
        } @else if (failed()) {
          <div class="alert" role="alert">
            <app-icon name="warning" />
            <div>
              <p class="alert-title">This page could not be loaded</p>
              <p>Try again in a moment.</p>
              <button type="button" class="btn secondary sm" (click)="again()">
                Try again
              </button>
            </div>
          </div>
        } @else {
          <app-skeleton [label]="'Loading the ' + lowerTitle()" [lines]="8" />
        }
      </article>
    </div>
  `,
  styles: `
    .policy {
      max-width: 44rem;
      margin-inline: auto;
      padding-block: var(--space-6) var(--space-8);
    }
    .head {
      margin-bottom: var(--space-7);
      padding-bottom: var(--space-5);
      border-bottom: var(--border-hair);
    }
    .owner {
      margin: 0 0 var(--space-2);
      color: var(--ink-3);
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
    }
    .title {
      margin: 0;
      font: var(--type-headline);
    }
    .updated {
      margin: var(--space-3) 0 0;
      color: var(--ink-3);
      font: var(--type-small);
    }
    .contact {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      margin: var(--space-4) 0 0;
      font: var(--type-small);
    }
    .contact dt {
      color: var(--ink-3);
    }
    .contact dd {
      margin: 0;
      color: var(--ink);
    }
    .contact a {
      color: inherit;
    }
    .unwritten {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--ink-2);
      font: var(--type-reading);
    }
  `,
})
export class PolicyPage {
  /** Which policy, from the route's data. */
  readonly policy = input.required<SitePolicyKind>();
  /** True for Orbit's own document of that kind: it is part of the build and needs no settings. */
  readonly orbit = input(false);
  /** True for the data processing agreement, which is Orbit's alone. */
  readonly agreement = input(false);

  private readonly store = inject(SiteSettingsStore);
  private readonly loader = inject(SiteSettingsLoader);
  private readonly here = inject(HERE);
  private readonly status = inject(ServiceStatusStore);
  /**
   * Whether the page shows Orbit's own document: where the route asks for
   * it, and on the platform at any address outside an organisation, where
   * there is no organisation whose policy it could be.
   */
  protected readonly own = computed(
    () =>
      this.orbit() ||
      this.agreement() ||
      (can('workspaces') && this.here.place.slug === null),
  );
  /** What Orbit's documents say differently by how this build is hosted. */
  private readonly hosting = {
    sharedAddress: this.here.form.kind === 'path',
  };

  protected readonly settings = this.store.settings;
  protected readonly failed = computed(
    () =>
      !this.own() && this.store.failed() && this.store.settings() === null,
  );
  protected readonly title = computed(() =>
    this.agreement()
      ? ORBIT_AGREEMENT_TITLE
      : (this.own() ? ORBIT_PAGE_TITLES : POLICY_PAGE_TITLES)[this.policy()],
  );
  /**
   * Whoever operates Orbit, on Orbit's own privacy page: the contact the
   * operator has set, or that there is none yet. Nothing where the platform
   * has not been asked or did not say.
   */
  private readonly showsContact = computed(
    () =>
      this.own() && !this.agreement() && this.policy() === 'privacyPolicy',
  );
  protected readonly contact = computed(() => {
    if (!this.showsContact()) {
      return null;
    }
    const contact = this.status.operatorContact();
    return contact === 'unknown' ? null : { of: contact };
  });
  protected readonly lowerTitle = computed(() => this.title().toLowerCase());
  protected readonly found = computed(() =>
    this.agreement()
      ? ORBIT_DPA
      : this.own()
        ? this.policy() === 'privacyPolicy'
          ? orbitPrivacy(this.hosting)
          : ORBIT_TERMS
        : (this.store.settings()?.[this.policy()] ?? null),
  );
  protected readonly empty = computed(() => {
    const found = this.found();
    return !!found && !hasWords(found.content);
  });

  protected readonly unwritten = computed(() => UNWRITTEN[this.policy()]);

  constructor() {
    // Only Orbit's own privacy page names the operator: no other page asks the platform.
    effect(() => {
      if (this.showsContact()) {
        this.status.ask();
      }
    });
  }

  protected again(): void {
    this.loader.load();
  }
}
