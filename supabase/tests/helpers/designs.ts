// Report designs for the tests: the two seeded definitions as the database
// holds them, small changes to them, and a template published in two calls.
import { readFileSync } from 'node:fs';
import { one, type Row } from './db.ts';
import { sha256 } from './domain.ts';
import { ok } from './expect.ts';
import type { Persona } from './personas.ts';
import type { Workspace } from './world.ts';

export const STANDARD_VERSION_ID = '00000000-0000-4000-8000-000000000101';
export const STANDARD_TEMPLATE_ID = '00000000-0000-4000-8000-000000000001';
export const REEL_VERSION_ID = '01400000-0000-4000-8000-000000000004';
export const REEL_TEMPLATE_ID = '01400000-0000-4000-8000-000000000003';
export const DESIGN_BYTES = 204800;

const text = async (versionId: string): Promise<string> =>
  (await one('select definition_text from app.report_template_versions where id = $1', [versionId])).definition_text;

/** The Reel's stored text, or the same design with a change, written without white space. */
export async function design(change?: (d: any) => void): Promise<string> {
  const stored = await text(REEL_VERSION_ID);
  if (!change) {
    return stored;
  }
  const d = JSON.parse(stored);
  change(d);
  return JSON.stringify(d);
}

/** The standard definition (schema version 1), or the same with a change. */
export async function classic(change?: (d: any) => void): Promise<string> {
  const stored = await text(STANDARD_VERSION_ID);
  if (!change) {
    return stored;
  }
  const d = JSON.parse(stored);
  change(d);
  return JSON.stringify(d);
}

/** A design of exactly this many bytes: the Reel with one text made longer. */
export async function designOfBytes(bytes: number): Promise<string> {
  const base = await design((d) => { d.pages[0].name = ''; });
  const room = bytes - Buffer.byteLength(base);
  return design((d) => { d.pages[0].name = 'x'.repeat(room); });
}

export const checksumOf = sha256;

export interface PublishedTemplate {
  id: string;
  versionId: string;
  checksum: string;
  template: Row;
}

/** A template of the workspace created from a text and published at once: two calls, as the browser makes them. */
export async function publishedTemplate(
  ws: Workspace,
  name: string,
  definition?: string,
  options: { who?: Persona; surveyId?: string | null; checkedSurveyVersionId?: string | null } = {},
): Promise<PublishedTemplate> {
  const who = options.who ?? ws.owner;
  const sent = definition ?? await design();
  const made = await ok(who, 'create_report_template', {
    ws: ws.id, body: JSON.stringify({ name, surveyId: options.surveyId ?? null }), definition: sent,
  });
  const version = await ok(who, 'publish_report_template', {
    ws: ws.id, template_id: made.id, definition: sent, edit_counter: made.editCounter,
    checked_survey_version_id: options.checkedSurveyVersionId ?? null,
  });
  return { id: made.id, versionId: version.id, checksum: version.contentChecksum, template: version.template };
}

export interface DesignCase {
  name: string;
  showsEveryComment: boolean;
  minimum: number | null;
  checksum: string;
  text: string;
}

/** The designs the engine drew, with what it lifts out of each (tools/db/cases/designs.json). */
export function designCases(): DesignCase[] {
  const file = new URL('../../../tools/db/cases/designs.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')).designs;
}
