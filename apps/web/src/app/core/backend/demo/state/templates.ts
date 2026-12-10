import type {
  CycleId,
  ExportFormat,
  ExportJobId,
  IsoDateTime,
  ReportTemplateId,
  ReportTemplateVersionId,
  SiteSettings,
  StoredReportDefinition,
  SurveyId,
  SurveyVersionId,
  UserId,
} from '@orbit360/contract';

// Owned by the track for site settings, report templates and exports.

/**
 * A report template across its draft and its versions. The standard one is a
 * row like any other. The fields a row of the first seed did not hold are
 * optional, and read as the standard's: no description, for every survey, no
 * draft, never archived, created by nobody.
 */
export interface ReportTemplateRow {
  readonly id: ReportTemplateId;
  readonly name: string;
  readonly isStandard: boolean;
  readonly createdAt: IsoDateTime;
  readonly description?: string | null;
  /** The survey a template for one survey is for; `null` for a general one. */
  readonly scopeSurveyId?: SurveyId | null;
  /** The draft's definition, of either schema version; `null` where there is no draft. */
  readonly draft?: StoredReportDefinition | null;
  /** Goes up by one with every change of the draft: the edit token a save must name. */
  readonly editCounter?: number;
  readonly archivedAt?: IsoDateTime | null;
  readonly createdById?: UserId | null;
  readonly updatedAt?: IsoDateTime;
  readonly [field: string]: unknown;
}

/** One published, frozen version of a report template. */
export interface ReportTemplateVersionRow {
  readonly id: ReportTemplateVersionId;
  readonly templateId: ReportTemplateId;
  readonly versionNumber: number;
  /** Version 1, kept as it was published for ever, or a design. */
  readonly definition: StoredReportDefinition;
  readonly publishedAt: IsoDateTime;
  /** `null` only for the standard template's version. */
  readonly publishedById?: UserId | null;
  readonly withdrawnAt?: IsoDateTime | null;
  /** The survey version it was checked against when published; `null` for a general one. */
  readonly scopeSurveyVersionId?: SurveyVersionId | null;
  readonly [field: string]: unknown;
}

/**
 * One export an administrator asked for. The demonstration makes the file as
 * it is asked for, so a job is complete from the moment it exists; the file is
 * made again from the stored results each time it is downloaded.
 */
export interface ExportJobRow {
  readonly id: ExportJobId;
  readonly cycleId: CycleId;
  /** The one ratee exported; `null` for every ratee of the cycle. */
  readonly rateeId: UserId | null;
  readonly format: ExportFormat;
  readonly requestedById: UserId;
  readonly requestedAt: IsoDateTime;
  readonly completedAt: IsoDateTime;
  readonly expiresAt: IsoDateTime;
}

/** What the site is set to say about itself. */
export interface SettingsRow {
  /** One line of text, or `null` where no contact is configured. */
  readonly supportContact: string | null;
  /** The company's name, logo, copyright line and policies; the seed's where a snapshot holds none. */
  readonly site?: SiteSettings;
  readonly [field: string]: unknown;
}
