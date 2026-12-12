import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  SITE_COMPANY_NAME_MAX,
  SITE_COPYRIGHT_LINE_MAX,
  SITE_LOGO_MEDIA_TYPES,
  SITE_POLICY_KINDS,
  SITE_SETTINGS_ROUTES,
  type RichTextDocument,
  type SitePolicyKind,
  type SiteSettings,
  type UpdateSiteSettingsRequest,
} from '@orbit360/contract';
import { ApiClientService } from '../../../core/api/api-client.service';
import { SiteSettingsStore } from '../../../core/site/site-settings.store';
import { ToastService } from '../../../shared/services/toast.service';
import {
  AppDatePipe,
  BusyDirective,
  CardComponent,
  FIELD,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SegmentedComponent,
  SkeletonComponent,
  uniqueName,
  type Segment,
} from '../../../shared/ui';
import { RichTextEditorComponent } from '../../../shared/ui/rich-text/rich-text-editor.component';
import { RichTextComponent } from '../../../shared/ui/rich-text/rich-text.component';
import { DataProtectionSettingsComponent } from '../../data-protection/data-protection-settings.component';
import { StructureEditorComponent } from '../organisation/structure/structure-editor.component';
import { STRUCTURE } from '../organisation/structure/structure-words';
import { readLogoFile } from './logo-file';
import {
  LOGO_REFUSED,
  POLICY_PATHS,
  POLICY_TITLES,
  SITE_SETTINGS,
  explainSettings,
  type SettingsField,
} from './site-settings-words';

/** What the form holds while it is edited. */
interface Draft {
  readonly companyName: string;
  /** The logo's `data:` address, or `null` for none. */
  readonly logo: string | null;
  readonly copyrightLine: string;
  readonly privacyPolicy: RichTextDocument;
  readonly termsOfUse: RichTextDocument;
}

const draftOf = (settings: SiteSettings): Draft => ({
  companyName: settings.companyName,
  logo: settings.logo?.dataUrl ?? null,
  copyrightLine: settings.copyrightLine,
  privacyPolicy: settings.privacyPolicy.content,
  termsOfUse: settings.termsOfUse.content,
});

const hasWords = (document: RichTextDocument): boolean =>
  JSON.stringify(document).includes('"text":"');

const MODES: readonly Segment[] = [
  { value: 'write', label: SITE_SETTINGS.write, icon: 'edit' },
  { value: 'preview', label: SITE_SETTINGS.preview, icon: 'preview' },
];

/**
 * Organisation settings, for a super administrator: the company's name and logo, the
 * copyright statement, and the two policies, each written in the editor of
 * formatted text with a preview drawn exactly as a visitor reads it. One
 * save keeps them all; what the server refuses is said beside its field and
 * what was typed is kept.
 */
@Component({
  selector: 'app-site-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DataProtectionSettingsComponent,
    RouterLink,
    AppDatePipe,
    BusyDirective,
    CardComponent,
    FIELD,
    IconComponent,
    IllustrationComponent,
    PAGE_HEADER,
    SegmentedComponent,
    SkeletonComponent,
    RichTextComponent,
    RichTextEditorComponent,
    StructureEditorComponent,
  ],
  templateUrl: './site-settings.page.html',
  styleUrl: './site-settings.page.scss',
})
export class SiteSettingsPage {
  private readonly api = inject(ApiClientService);
  private readonly store = inject(SiteSettingsStore);
  private readonly toasts = inject(ToastService);

  protected readonly words = SITE_SETTINGS;
  protected readonly structureWords = STRUCTURE;
  protected readonly policies = SITE_POLICY_KINDS;
  protected readonly policyTitles = POLICY_TITLES;
  protected readonly policyPaths = POLICY_PATHS;
  protected readonly modes = MODES;
  protected readonly nameMax = SITE_COMPANY_NAME_MAX;
  protected readonly copyrightMax = SITE_COPYRIGHT_LINE_MAX;
  protected readonly accept = SITE_LOGO_MEDIA_TYPES.join(',');
  protected readonly logoId = uniqueName('site-logo');

  protected readonly status = signal<'LOADING' | 'FAILED' | 'CONTENT'>(
    'LOADING',
  );
  /** The settings as last read or saved: what the form is compared with. */
  protected readonly saved = signal<SiteSettings | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly errors = signal<Partial<Record<SettingsField, string>>>(
    {},
  );
  protected readonly notice = signal<'PROBLEMS' | 'STALE' | 'FAILED' | null>(
    null,
  );
  protected readonly saving = signal(false);
  protected readonly mode = signal<Record<SitePolicyKind, string>>({
    privacyPolicy: 'write',
    termsOfUse: 'write',
  });

  protected readonly changed = computed(() => {
    const saved = this.saved();
    const draft = this.draft();
    return (
      !!saved &&
      !!draft &&
      JSON.stringify(draftOf(saved)) !== JSON.stringify(draft)
    );
  });

  constructor() {
    this.read();
  }

  protected read(): void {
    this.status.set('LOADING');
    this.api.get<SiteSettings>(SITE_SETTINGS_ROUTES.read).subscribe({
      next: (settings) => {
        this.take(settings);
        this.status.set('CONTENT');
      },
      error: () => this.status.set('FAILED'),
    });
  }

  protected typed(field: 'companyName' | 'copyrightLine', event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.change({ [field]: value });
  }

  protected written(policy: SitePolicyKind, document: RichTextDocument): void {
    this.change({ [policy]: document });
  }

  protected setMode(policy: SitePolicyKind, mode = 'write'): void {
    this.mode.update((modes) => ({ ...modes, [policy]: mode }));
  }

  protected isEmpty(document: RichTextDocument): boolean {
    return !hasWords(document);
  }

  protected async chosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // The same file may be chosen again after a refusal.
    input.value = '';
    if (!file) {
      return;
    }
    const logo = await readLogoFile(file);
    if (logo.ok) {
      this.change({ logo: logo.dataUrl });
      this.errors.update(({ logo: _, ...rest }) => rest);
    } else {
      this.errors.update((errors) => ({
        ...errors,
        logo: LOGO_REFUSED[logo.reason],
      }));
    }
  }

  protected removeLogo(): void {
    this.change({ logo: null });
    this.errors.update(({ logo: _, ...rest }) => rest);
  }

  protected discard(): void {
    const saved = this.saved();
    if (saved) {
      this.take(saved);
    }
  }

  protected save(): void {
    const draft = this.draft();
    const saved = this.saved();
    if (!draft || !saved || this.saving()) {
      return;
    }
    const problems = this.problemsOf(draft);
    this.errors.set(problems);
    if (Object.keys(problems).length > 0) {
      this.notice.set('PROBLEMS');
      return;
    }
    const body: UpdateSiteSettingsRequest = {
      companyName: draft.companyName,
      logo: draft.logo === null ? null : { dataUrl: draft.logo },
      copyrightLine: draft.copyrightLine,
      privacyPolicy: draft.privacyPolicy,
      termsOfUse: draft.termsOfUse,
      editCounter: saved.editCounter,
    };
    this.saving.set(true);
    this.notice.set(null);
    this.api.put<SiteSettings>(SITE_SETTINGS_ROUTES.update, body).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.take(settings);
        this.toasts.confirm(this.words.saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const explained = explainSettings(error);
        this.errors.set(explained.fields);
        this.notice.set(
          explained.stale
            ? 'STALE'
            : Object.keys(explained.fields).length > 0
              ? 'PROBLEMS'
              : 'FAILED',
        );
      },
    });
  }

  /** What is plainly wrong before anything is sent. */
  private problemsOf(draft: Draft): Partial<Record<SettingsField, string>> {
    const name = draft.companyName.trim();
    return {
      ...(name === '' ? { companyName: this.words.nameMissing } : {}),
      ...(name.length > SITE_COMPANY_NAME_MAX
        ? { companyName: this.words.nameTooLong }
        : {}),
      ...(draft.copyrightLine.trim().length > SITE_COPYRIGHT_LINE_MAX
        ? { copyrightLine: this.words.copyrightTooLong }
        : {}),
    };
  }

  private change(part: Partial<Draft>): void {
    this.draft.update((draft) => draft && { ...draft, ...part });
  }

  /** Takes settings as the form's starting point, and tells the shell. */
  private take(settings: SiteSettings): void {
    this.saved.set(settings);
    this.draft.set(draftOf(settings));
    this.errors.set({});
    this.notice.set(null);
    this.store.set(settings);
  }

  /** The levels were saved by their own editor, which has told the store. */
  protected structureSaved(): void {
    this.toasts.confirm(STRUCTURE.saved);
  }
}
