/**
 * Every method and address the web client calls under the API prefix, with
 * the module that answers it. Each backend answers from this one list: an
 * operation a backend has not built answers 501, and no page reaches it.
 *
 * `:name` in an address is an identifier; a malformed one is refused before
 * the operation is called.
 */
export const REGISTRY = [
  // Session.
  { route: 'GET /public-config', module: 'session' },
  { route: 'GET /users/me', module: 'session' },
  { route: 'POST /auth/sign-in', module: 'session' },
  { route: 'POST /auth/sign-out', module: 'session' },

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
  // What a cycle is for, and the notice a person reads before answering.
  { route: 'PUT /cycles/:cycleId/purpose', module: 'cycles' },
  { route: 'GET /cycles/:cycleId/notice', module: 'cycles' },
  { route: 'POST /cycles/:cycleId/notice/seen', module: 'cycles' },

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
  { route: 'POST /users/bulk', module: 'people' },

  // The organisation list.
  { route: 'GET /organisation/units', module: 'organisation' },
  { route: 'POST /organisation/units', module: 'organisation' },
  { route: 'PATCH /organisation/units/:id', module: 'organisation' },
  { route: 'DELETE /organisation/units/:id', module: 'organisation' },
  { route: 'GET /organisation/structure', module: 'organisation' },
  { route: 'PUT /organisation/structure', module: 'organisation' },
  {
    route: 'POST /organisation/structure/levels/:id/remove',
    module: 'organisation',
  },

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

  // Organisation settings: the company's name and logo, the copyright line, the policies.
  { route: 'GET /site-settings', module: 'site-settings' },
  { route: 'PUT /site-settings', module: 'site-settings' },

  // Personal data: the officer and the retention period, a person's own data, requests for access or a correction.
  { route: 'GET /data-protection', module: 'data-protection' },
  { route: 'PUT /data-protection', module: 'data-protection' },
  { route: 'POST /data-protection/agreement', module: 'data-protection' },
  { route: 'GET /data-protection/my-data', module: 'data-protection' },
  { route: 'GET /data-protection/my-requests', module: 'data-protection' },
  { route: 'GET /data-protection/notices', module: 'data-protection' },
  { route: 'GET /data-protection/requests', module: 'data-protection' },
  { route: 'POST /data-protection/requests', module: 'data-protection' },
  {
    route: 'POST /data-protection/requests/:requestId/close',
    module: 'data-protection',
  },

  // The AI coach: the organisation's switch and its use yesterday, a cycle's switch, and a reader's own conversation.
  { route: 'GET /coach/settings', module: 'coach' },
  { route: 'PUT /coach/settings', module: 'coach' },
  { route: 'GET /coach/meter', module: 'coach' },
  { route: 'PUT /cycles/:cycleId/coach', module: 'coach' },
  { route: 'GET /coach/cycles/:cycleId/status', module: 'coach' },
  { route: 'POST /coach/cycles/:cycleId/turn', module: 'coach' },
  { route: 'POST /coach/cycles/:cycleId/useful', module: 'coach' },
] as const;

export type RouteKey = (typeof REGISTRY)[number]['route'];
export type ModuleName = (typeof REGISTRY)[number]['module'];
