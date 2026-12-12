import type { Handlers } from '../registry';
import { adminHomeRoutes } from './admin-home';
import { answeringRoutes } from './answering';
import { coachRoutes } from './coach';
import { cyclesRoutes } from './cycles';
import { dataProtectionRoutes } from './data-protection';
import { exportsRoutes } from './exports';
import { organisationRoutes } from './organisation';
import { peopleRoutes } from './people';
import { reportTemplatesRoutes } from './report-templates';
import { reportsRoutes } from './reports';
import { reviewSessionsRoutes } from './review-sessions';
import { sessionRoutes } from './session';
import { siteSettingsRoutes } from './site-settings';
import { surveyImagesRoutes } from './survey-images';
import { surveysRoutes } from './surveys';

/**
 * Every handler file's routes, by the module the registry names. The list is
 * complete: a new operation is a line in the registry and a route in one of
 * these files, and this file does not change.
 */
export const HANDLERS: Handlers = {
  session: sessionRoutes,
  reports: reportsRoutes,
  'admin-home': adminHomeRoutes,
  answering: answeringRoutes,
  'review-sessions': reviewSessionsRoutes,
  cycles: cyclesRoutes,
  people: peopleRoutes,
  organisation: organisationRoutes,
  surveys: surveysRoutes,
  'survey-images': surveyImagesRoutes,
  'report-templates': reportTemplatesRoutes,
  exports: exportsRoutes,
  'site-settings': siteSettingsRoutes,
  'data-protection': dataProtectionRoutes,
  coach: coachRoutes,
};
