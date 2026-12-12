import { Injectable } from '@angular/core';
import type { StructureDraft } from '../admin/organisation/structure/structure-editor.component';

/**
 * What was typed in a step of the set-up and not saved, kept for as long as
 * the wizard is open: a step left by Back, by Skip or from the side shows it
 * again when it is come back to.
 */
@Injectable()
export class SetupDrafts {
  structure: StructureDraft | null = null;
}
