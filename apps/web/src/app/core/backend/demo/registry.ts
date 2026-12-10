import type { Route } from './context';

/**
 * Every method and address the web client calls under the API prefix, with
 * the handler file that answers it. `registry.spec.ts` reads the web client's
 * source and fails when it calls an address that is not listed here.
 *
 * An entry says where the handler belongs, not whether it is written: a file
 * under `handlers/` exports the routes it answers, and an entry with no route
 * there is pending and answers 501. To add an operation, add its line here
 * under its module, then its route in that module's handler file.
 *
 * `:name` in an address is an identifier; a malformed one is refused before
 * the handler is called.
 */
export const REGISTRY = [
  // Session and the demonstration's own operations.
  { route: 'GET /public-config', module: 'session' },
  { route: 'GET /users/me', module: 'session' },
  { route: 'POST /auth/sign-in', module: 'session' },
  { route: 'POST /auth/sign-out', module: 'session' },
  { route: 'GET /demo/people', module: 'session' },
  { route: 'POST /demo/reset', module: 'session' },

  // Reports.
  { route: 'GET /reports/mine', module: 'reports' },
  { route: 'GET /reports/team', module: 'reports' },
  { route: 'GET /reports/cycles/:cycleId', module: 'reports' },
  { route: 'POST /reports/cycles/:cycleId/recompute', module: 'reports' },
  { route: 'GET /reports/cycles/:cycleId/ratees', module: 'reports' },
  { route: 'GET /reports/cycles/:cycleId/ratees/:rateeId', module: 'reports' },

  // The administrators' home.
  { route: 'GET /admin-home', module: 'admin-home' },

  // Answering, one assignment at a time.
  { route: 'GET /assignments/mine', module: 'answering' },
  { route: 'GET /assignments/:assignmentId', module: 'answering' },
  { route: 'PATCH /assignments/:assignmentId/answers', module: 'answering' },
  { route: 'POST /assignments/:assignmentId/submit', module: 'answering' },

  // Answering, several reviewees in one form.
  { route: 'GET /review-sessions/:reviewSessionId', module: 'review-sessions' },
  {
    route: 'PATCH /review-sessions/:reviewSessionId/answers',
    module: 'review-sessions',
  },
  {
    route: 'POST /review-sessions/:reviewSessionId/submit',
    module: 'review-sessions',
  },
  {
    route:
      'POST /review-sessions/:reviewSessionId/members/:assignmentId/submit',
    module: 'review-sessions',
  },

  // Cycles.
  { route: 'GET /cycles', module: 'cycles' },
  { route: 'POST /cycles', module: 'cycles' },
  { route: 'GET /cycles/:cycleId', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/readiness', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/activate', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/close', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/release-results', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/ratees', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/ratees', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/assignments', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/assignments', module: 'cycles' },
  {
    route: 'DELETE /cycles/:cycleId/assignments/:assignmentId',
    module: 'cycles',
  },
  { route: 'POST /cycles/:cycleId/assignments/generate', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/completion', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/report-template', module: 'cycles' },
  { route: 'PUT /cycles/:cycleId/report-template', module: 'cycles' },

  // People.
  { route: 'GET /users', module: 'people' },
  { route: 'GET /users/overview', module: 'people' },
  { route: 'GET /users/:userId', module: 'people' },
  { route: 'POST /users', module: 'people' },
  { route: 'PATCH /users/:userId', module: 'people' },
  { route: 'PUT /users/:userId/role', module: 'people' },
  { route: 'POST /users/:userId/deactivate', module: 'people' },
  { route: 'POST /users/:userId/reactivate', module: 'people' },
  { route: 'POST /users/:userId/reset-password', module: 'people' },
  { route: 'POST /users/:userId/unlock', module: 'people' },

  // The organisation list.
  { route: 'GET /organisation/units', module: 'organisation' },
  { route: 'POST /organisation/units', module: 'organisation' },
  { route: 'PATCH /organisation/units/:id', module: 'organisation' },
  { route: 'DELETE /organisation/units/:id', module: 'organisation' },

  // Questionnaires and their versions.
  { route: 'GET /surveys', module: 'surveys' },
  { route: 'POST /surveys', module: 'surveys' },
  { route: 'GET /surveys/:surveyId', module: 'surveys' },
  { route: 'PUT /surveys/:surveyId/draft', module: 'surveys' },
  { route: 'POST /surveys/:surveyId/publish', module: 'surveys' },
  { route: 'GET /survey-versions/on-offer', module: 'surveys' },
  { route: 'GET /survey-versions/:versionId', module: 'surveys' },

  // Pictures of a questionnaire. The last is fetched by an <img>, not by the access layer.
  { route: 'GET /surveys/:surveyId/images', module: 'survey-images' },
  { route: 'POST /surveys/:surveyId/images', module: 'survey-images' },
  { route: 'PUT /surveys/:surveyId/images/order', module: 'survey-images' },
  { route: 'PUT /surveys/:surveyId/images/:imageId', module: 'survey-images' },
  {
    route: 'DELETE /surveys/:surveyId/images/:imageId',
    module: 'survey-images',
  },
  { route: 'GET /survey-images/:imageId/content', module: 'survey-images' },

  // Report templates.
  { route: 'GET /report-templates', module: 'report-templates' },
  { route: 'POST /report-templates', module: 'report-templates' },
  { route: 'POST /report-templates/preview', module: 'report-templates' },
  { route: 'GET /report-templates/:templateId', module: 'report-templates' },
  {
    route: 'PUT /report-templates/:templateId/draft',
    module: 'report-templates',
  },
  {
    route: 'POST /report-templates/:templateId/draft',
    module: 'report-templates',
  },
  {
    route: 'POST /report-templates/:templateId/publish',
    module: 'report-templates',
  },
  {
    route: 'GET /report-templates/:templateId/versions/:versionId',
    module: 'report-templates',
  },

  // Exports.
  { route: 'POST /exports', module: 'exports' },
  { route: 'GET /exports/:exportJobId', module: 'exports' },
  { route: 'POST /exports/:exportJobId/download', module: 'exports' },

  // Site settings: the company's name and logo, the copyright line, the policies.
  { route: 'GET /site-settings', module: 'site-settings' },
  { route: 'PUT /site-settings', module: 'site-settings' },
] as const;

export type RouteKey = (typeof REGISTRY)[number]['route'];
export type ModuleName = (typeof REGISTRY)[number]['module'];

/** The routes one handler file answers, by the registry's own keys. */
export type ModuleRoutes = { readonly [Key in RouteKey]?: Route };

/** Every handler file's routes, by the module the registry names. */
export type Handlers = Readonly<Record<ModuleName, ModuleRoutes>>;
