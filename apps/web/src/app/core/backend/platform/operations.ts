import type { RouteKey } from '../registry';
import type { Operation } from './context';
import * as answering from './operations/answering';
import * as coach from './operations/coach';
import * as cycles from './operations/cycles';
import * as dataProtection from './operations/data-protection';
import * as exportsOf from './operations/exports';
import * as organisation from './operations/organisation';
import * as people from './operations/people';
import * as templates from './operations/report-templates';
import * as reports from './operations/reports';
import * as session from './operations/session';
import * as settings from './operations/site-settings';
import * as surveys from './operations/surveys';

/**
 * Every operation of the registry, as the platform answers it. The type is
 * over the registry's own keys, so an operation added there and not here
 * fails the build.
 *
 * Hidden: what the platform has no counterpart for. Each belongs to a
 * capability the platform does not hold (`capabilities.ts`), so no page that
 * calls it is drawn.
 */
export const OPERATIONS: Readonly<Record<RouteKey, Operation>> = {
  // Session. Signing in is a navigation, not a request.
  'GET /public-config': session.publicConfig,
  'GET /users/me': session.me,
  'POST /auth/sign-in': 'hidden',
  'POST /auth/sign-out': session.signOut,

  // Reports.
  'GET /reports/mine': reports.reportsMine,
  'GET /reports/team': reports.reportsTeam,
  'GET /reports/cycles/:cycleId': reports.cycleReports,
  'POST /reports/cycles/:cycleId/recompute': reports.recomputeResults,
  'GET /reports/cycles/:cycleId/ratees': reports.cycleReportRatees,
  'GET /reports/cycles/:cycleId/ratees/:rateeId': reports.report,

  'GET /admin-home': reports.adminHome,

  // Answering, one assignment at a time.
  'GET /assignments/mine': answering.myAssignments,
  'GET /assignments/:assignmentId': answering.myAssignment,
  'PATCH /assignments/:assignmentId/answers': answering.saveAnswers,
  'POST /assignments/:assignmentId/submit': answering.submitAssignment,

  // Several reviewees in one form: not on the platform.
  'GET /review-sessions/:reviewSessionId': 'hidden',
  'PATCH /review-sessions/:reviewSessionId/answers': 'hidden',
  'POST /review-sessions/:reviewSessionId/submit': 'hidden',
  'POST /review-sessions/:reviewSessionId/members/:assignmentId/submit':
    'hidden',

  // Runs.
  'GET /cycles': cycles.cycles,
  'POST /cycles': cycles.createCycle,
  'GET /cycles/:cycleId': cycles.cycle,
  'GET /cycles/:cycleId/readiness': cycles.cycleReadiness,
  'POST /cycles/:cycleId/activate': cycles.activateCycle,
  'POST /cycles/:cycleId/close': cycles.closeCycle,
  'POST /cycles/:cycleId/release-results': cycles.releaseResults,
  'GET /cycles/:cycleId/ratees': cycles.cycleRatees,
  'POST /cycles/:cycleId/ratees': cycles.addCycleRatees,
  'GET /cycles/:cycleId/assignments': cycles.cycleAssignments,
  'POST /cycles/:cycleId/assignments': cycles.addAssignment,
  'DELETE /cycles/:cycleId/assignments/:assignmentId': cycles.removeAssignment,
  'POST /cycles/:cycleId/assignments/generate': cycles.generateAssignments,
  'GET /cycles/:cycleId/completion': cycles.cycleCompletion,
  'GET /cycles/:cycleId/report-template': cycles.cycleTemplate,
  'PUT /cycles/:cycleId/report-template': cycles.bindTemplate,
  'PUT /cycles/:cycleId/purpose': cycles.setCyclePurpose,
  'GET /cycles/:cycleId/notice': cycles.cycleNotice,
  'POST /cycles/:cycleId/notice/seen': cycles.acknowledgeNotice,

  // People. There are no passwords on the platform.
  'GET /users': people.people,
  'GET /users/overview': people.peopleOverview,
  'GET /users/:userId': people.person,
  'POST /users': people.createPerson,
  'PATCH /users/:userId': people.updatePerson,
  'PUT /users/:userId/role': people.setRole,
  'POST /users/:userId/deactivate': people.deactivatePerson,
  'POST /users/:userId/reactivate': people.reactivatePerson,
  'POST /users/bulk': people.addPeople,
  'POST /users/:userId/reset-password': 'hidden',
  'POST /users/:userId/unlock': 'hidden',

  // The organisation list.
  'GET /organisation/units': organisation.orgUnits,
  'POST /organisation/units': organisation.addOrgUnit,
  'PATCH /organisation/units/:id': organisation.changeOrgUnit,
  'DELETE /organisation/units/:id': organisation.removeOrgUnit,
  'GET /organisation/structure': organisation.orgStructure,
  'PUT /organisation/structure': organisation.saveOrgLevels,
  'POST /organisation/structure/levels/:id/remove':
    organisation.removeOrgLevel,

  // Questionnaires and their versions.
  'GET /surveys': surveys.surveys,
  'POST /surveys': surveys.createSurvey,
  'GET /surveys/:surveyId': surveys.survey,
  'PUT /surveys/:surveyId/draft': surveys.saveSurveyDraft,
  'POST /surveys/:surveyId/publish': surveys.publishSurvey,
  'GET /survey-versions/on-offer': surveys.surveyVersionsOnOffer,
  'GET /survey-versions/:versionId': surveys.surveyVersion,

  // Pictures of a questionnaire: not on the platform.
  'GET /surveys/:surveyId/images': 'hidden',
  'POST /surveys/:surveyId/images': 'hidden',
  'PUT /surveys/:surveyId/images/order': 'hidden',
  'PUT /surveys/:surveyId/images/:imageId': 'hidden',
  'DELETE /surveys/:surveyId/images/:imageId': 'hidden',
  'GET /survey-images/:imageId/content': 'hidden',

  // Report templates and designs.
  'GET /report-templates': templates.reportTemplates,
  'POST /report-templates': templates.createReportTemplate,
  'POST /report-templates/preview': templates.previewReportTemplate,
  'GET /report-templates/:templateId': templates.reportTemplate,
  'PUT /report-templates/:templateId/draft': templates.saveReportTemplateDraft,
  'POST /report-templates/:templateId/draft': templates.startReportTemplateDraft,
  'POST /report-templates/:templateId/publish': templates.publishReportTemplate,
  'GET /report-templates/:templateId/versions/:versionId': templates.reportTemplateVersion,

  // Exports: a CSV file, made in the browser.
  'POST /exports': exportsOf.createExport,
  'GET /exports/:exportJobId': exportsOf.exportJob,
  'POST /exports/:exportJobId/download': exportsOf.downloadExport,

  // Organisation settings.
  'GET /site-settings': settings.siteSettings,
  'PUT /site-settings': settings.saveSiteSettings,

  // Personal data.
  'GET /data-protection': dataProtection.dataProtection,
  'PUT /data-protection': dataProtection.saveDataProtection,
  'POST /data-protection/agreement': dataProtection.acceptAgreement,
  'GET /data-protection/my-data': dataProtection.myData,
  'GET /data-protection/my-requests': dataProtection.myDataRequests,
  'GET /data-protection/notices': dataProtection.myNotices,
  'GET /data-protection/requests': dataProtection.dataRequests,
  'POST /data-protection/requests': dataProtection.requestData,
  'POST /data-protection/requests/:requestId/close':
    dataProtection.closeDataRequest,

  // The AI coach. The turn is the one operation that calls a function and not the database.
  'GET /coach/settings': coach.coachSettings,
  'PUT /coach/settings': coach.saveCoachSettings,
  'GET /coach/meter': coach.coachMeter,
  'PUT /cycles/:cycleId/coach': coach.setCycleCoach,
  'GET /coach/cycles/:cycleId/status': coach.coachStatus,
  'POST /coach/cycles/:cycleId/turn': coach.coachTurn,
  'POST /coach/cycles/:cycleId/useful': coach.coachUseful,
};
