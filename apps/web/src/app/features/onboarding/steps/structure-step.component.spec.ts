import { NO_STRUCTURE } from '@orbit360/contract';
import type {
  OrgStructureDetail,
  SaveOrgLevelsRequest,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { withStructure } from '../../../core/site/site.testing';
import { render, said, settle } from '../../admin/dashboard/render.testing';
import { OrganisationApi } from '../../admin/organisation/organisation.api';
import { SetupDrafts } from '../setup-drafts';
import { StructureStepComponent } from './structure-step.component';

const UNDECIDED: OrgStructureDetail = { levels: [], nameLevelId: null, editCounter: 0 };

function open(drafts = new SetupDrafts()) {
  const reads: Subject<OrgStructureDetail>[] = [];
  const saves: { request: SaveOrgLevelsRequest; answer: Subject<OrgStructureDetail> }[] = [];
  const api = {
    structure: () => {
      const answer = new Subject<OrgStructureDetail>();
      reads.push(answer);
      return answer;
    },
    saveLevels: (request: SaveOrgLevelsRequest) => {
      const answer = new Subject<OrgStructureDetail>();
      saves.push({ request, answer });
      return answer;
    },
  };
  const fixture = render(StructureStepComponent, {}, [
    { provide: OrganisationApi, useValue: api },
    { provide: SetupDrafts, useValue: drafts },
    withStructure(NO_STRUCTURE),
  ]);
  const root = fixture.nativeElement as HTMLElement;
  const press = async (name: string) => {
    const control = Array.from(root.querySelectorAll<HTMLElement>('button')).find(
      (each) => said(each) === name,
    );
    if (!control) throw new Error(`no button named ${name}`);
    control.click();
    await settle(fixture);
  };
  const type = async (name: string, text: string) => {
    const input = root.querySelector<HTMLInputElement>(`[name="${name}"]`);
    if (!input) throw new Error(`no field named ${name}`);
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(fixture);
  };
  const load = async () => {
    reads.at(-1)?.next(UNDECIDED);
    await settle(fixture);
  };
  const names = () =>
    Array.from(root.querySelectorAll<HTMLInputElement>('.level [data-field="singular"]'), (input) => input.value);
  return { fixture, root, saves, drafts, press, type, load, names };
}

describe('StructureStepComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('passed over with names typed, saves them: nothing typed is dropped by Skip', async () => {
    const step = open();
    await step.load();
    await step.press('Two levels');
    await step.type('level-1-name', 'Faculty');

    const passed = step.fixture.componentInstance.passOver();
    await settle(step.fixture);
    expect(step.saves.map(({ request }) => request.levels.map((level) => level.singular))).toEqual([
      ['Faculty', 'Team'],
    ]);
    step.saves[0].answer.next({
      levels: [
        { id: 'a' as never, singular: 'Faculty', plural: 'Faculties', unitCount: 0, peopleCount: 0 },
        { id: 'b' as never, singular: 'Team', plural: 'Teams', unitCount: 0, peopleCount: 0 },
      ],
      nameLevelId: 'a' as never,
      editCounter: 1,
    });
    step.saves[0].answer.complete();
    await passed;
  });

  it('passed over with nothing typed, or with only a shape chosen, saves nothing', async () => {
    const step = open();
    await step.load();
    await step.fixture.componentInstance.passOver();
    await step.press('Four levels');
    await step.fixture.componentInstance.passOver();

    expect(step.saves).toHaveLength(0);
  });

  it('left with names that cannot be saved, keeps them for when it is come back to', async () => {
    const step = open();
    await step.load();
    await step.press('Two levels');
    await step.type('level-1-name', 'Faculty');
    await step.type('level-2-name', '');
    await step.fixture.componentInstance.passOver();
    expect(step.saves).toHaveLength(0);
    step.fixture.destroy();

    const again = open(step.drafts);
    await again.load();
    expect(again.names()).toEqual(['Faculty', '']);
  });
});
