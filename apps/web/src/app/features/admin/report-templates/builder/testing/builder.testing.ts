import { TestBed } from '@angular/core/testing';
import type {
  ReportDesign,
  ReportPreview,
  ReportTemplateDefinition,
  ReportTemplateDetail,
} from '@orbit360/contract';
import { reportDesignDefaultsBlankDesign as blank } from '@orbit360/engine';
import { Subject } from 'rxjs';
import { PreviewApi } from '../../preview/preview.api';
import { answer, standInApi } from '../../testing/api.stand-in';
import { TEMPLATE_ID, aDetail } from '../../testing/templates.testing';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { BuilderData } from '../preview/builder-data';

// What the specs of the builder share. Test sources only.

export const BLANK: ReportDesign = blank.BLANK_REPORT_DESIGN;

/** A template for any survey whose draft is a design. */
export function aDesignDetail(
  design: ReportDesign = BLANK,
  overrides: Partial<ReportTemplateDetail> = {},
): ReportTemplateDetail {
  return aDetail(design as unknown as ReportTemplateDefinition, {
    scope: 'GENERAL',
    survey: null,
    ...overrides,
  });
}

/** The store and the actions over stand-ins for the routes; the preview route answers when the spec chooses. */
export function setUpBuilder() {
  const { calls, provider } = standInApi();
  const previews: Subject<ReportPreview>[] = [];
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provider,
      {
        provide: PreviewApi,
        useValue: {
          preview: () => {
            const reply = new Subject<ReportPreview>();
            previews.push(reply);
            return reply;
          },
        },
      },
      BuilderData,
      BuilderStore,
      BuilderActions,
    ],
  });
  return {
    store: TestBed.inject(BuilderStore),
    actions: TestBed.inject(BuilderActions),
    calls,
    previews,
  };
}

/** A builder with a blank design loaded as its draft. */
export function loadedBuilder(detail: ReportTemplateDetail = aDesignDetail()) {
  const set = setUpBuilder();
  set.store.load(TEMPLATE_ID);
  answer(set.calls.get[0], detail);
  return set;
}
