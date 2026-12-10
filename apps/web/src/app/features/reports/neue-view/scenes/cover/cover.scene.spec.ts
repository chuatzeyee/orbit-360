import { NEUE_REPORTS } from '../../testing/neue-reports';
import { renderScene } from '../../testing/scene.testing';
import { coverModel } from './cover.model';
import { KINDS, SCENE } from './cover.scene';
import { COVER_WORDS } from './cover.words';

const text = (el: Element | null) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('the cover', () => {
  it('draws the person, the cycle and the template of the report, under a title that takes the focus', async () => {
    const { root, source } = await renderScene(SCENE, 'cover');
    const title = root.querySelector('h2') as HTMLElement;

    expect(title.id).toBe('nv-t-cover');
    expect(title.getAttribute('tabindex')).toBe('-1');
    expect(text(title)).toBe(source.report.ratee.displayName);
    expect(title.dataset['carry']).toBe('name');
    expect(text(root.querySelector('.nv-meta'))).toContain(
      source.report.cycle.name,
    );
    expect(text(root.querySelector('.nv-meta'))).toContain(
      source.report.template.name,
    );
  });

  it('draws a ring for each group and a tick for each response the server counted', async () => {
    const { root } = await renderScene(SCENE, 'cover');
    const model = coverModel(NEUE_REPORTS.full);
    const orbit = root.querySelector('.nv-orbit') as HTMLElement;

    expect(orbit.getAttribute('role')).toBe('img');
    expect(orbit.getAttribute('aria-label')).toBe(model.summary);
    expect(orbit.dataset['in']).toBe('orbit');
    expect(Object.keys(KINDS)).toContain('orbit');
    expect(root.querySelectorAll('.nv-orbit__ring')).toHaveLength(
      model.rings.length,
    );
    expect(root.querySelectorAll('.nv-orbit__t')).toHaveLength(
      model.rings.reduce((sum, ring) => sum + ring.angles.length, 0),
    );
    expect(text(root.querySelector('.nv-orbit__hub'))).toContain('responses');
  });

  it('draws a withheld group as a ring with no tick on it', async () => {
    const { root } = await renderScene(SCENE, 'cover', 'peersWithheld');
    const withheld = root.querySelectorAll(
      '.nv-orbit__ring[data-state="withheld"]',
    );

    expect(withheld.length).toBeGreaterThan(0);
    for (const ring of Array.from(withheld)) {
      expect(ring.querySelector('.nv-orbit__t')).toBeNull();
    }
  });

  it('marks a long name so it is set smaller', async () => {
    const { root } = await renderScene(SCENE, 'cover', 'longName');

    expect(root.querySelector('h2')?.getAttribute('data-len')).toBe('longer');
  });

  it('says the division under its own label, never as a bare code beside the job title', async () => {
    const { root, source } = await renderScene(SCENE, 'cover');
    const division = source.report.ratee.division as string;
    expect(text(root.querySelector('.nv-lede'))).toBe(
      source.report.ratee.jobTitle,
    );
    const rows = Array.from(root.querySelectorAll('.nv-meta > div'), text);
    expect(rows).toContain(`${COVER_WORDS.division}${division}`);
  });

  it('gives every entrance an order', async () => {
    const { root } = await renderScene(SCENE, 'cover');

    for (const el of Array.from(root.querySelectorAll('[data-in]'))) {
      expect(el.getAttribute('data-o')).toMatch(/^\d+$/);
    }
  });
});
