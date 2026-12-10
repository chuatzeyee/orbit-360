import type { Routes } from '@angular/router';
import { leaveGuard } from './editor/leave.guard';
import { TEMPLATES } from './words';

/**
 * Report templates, beneath /admin/report-templates: the list,
 * and one template's editor, which shows the draft, or the latest version read only
 * where there is no draft. Leaving the editor with unsaved changes asks first. The parent route asks for an administrator; the server refuses
 * everyone else whatever is drawn here.
 */
export const REPORT_TEMPLATE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: TEMPLATES.title,
    loadComponent: () =>
      import('./list/templates-list.page').then((m) => m.TemplatesListPage),
  },
  {
    path: ':templateId',
    title: 'Report template',
    canDeactivate: [leaveGuard],
    loadComponent: () =>
      import('./editor/template-editor.page').then((m) => m.TemplateEditorPage),
  },
];
