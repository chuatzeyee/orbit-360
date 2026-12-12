import type {
  OrgLevel,
  OrgLevelId,
  OrgUnitId,
  UserId,
  UserRole,
} from '@orbit360/contract';
import { sampleId } from './ids';

/**
 * The invented organisation of the demonstration, with a structure of its
 * own: three levels it calls Division, Department and Team; two Divisions,
 * four Departments, three Teams and fourteen people. Nobody here exists.
 * Every address is on a name reserved for examples, so no message can reach
 * anyone.
 */

export type SampleOrgLevelKey = 'division' | 'department' | 'team';

const level = (n: number, singular: string, plural: string): OrgLevel => ({
  id: sampleId<OrgLevelId>('orgLevel', n),
  singular,
  plural,
});

/** The organisation's own levels, from the top down. The first is written beside a name. */
export const SAMPLE_ORG_LEVELS: Readonly<Record<SampleOrgLevelKey, OrgLevel>> =
  {
    division: level(1, 'Division', 'Divisions'),
    department: level(2, 'Department', 'Departments'),
    team: level(3, 'Team', 'Teams'),
  };

export interface SampleOrgUnit {
  readonly id: OrgUnitId;
  readonly level: SampleOrgLevelKey;
  readonly name: string;
  readonly code: string;
  readonly parent: SampleOrgUnitKey | null;
}

const unit = (
  n: number,
  level: SampleOrgLevelKey,
  name: string,
  code: string,
  parent: SampleOrgUnitKey | null,
): SampleOrgUnit => ({
  id: sampleId<OrgUnitId>('orgUnit', n),
  level,
  name,
  code,
  parent,
});

export type SampleOrgUnitKey =
  | 'product'
  | 'people'
  | 'platform'
  | 'apps'
  | 'peopleTeam'
  | 'workplace'
  | 'reliability'
  | 'design'
  | 'quality';

export const SAMPLE_ORG_UNITS: Readonly<
  Record<SampleOrgUnitKey, SampleOrgUnit>
> = {
  product: unit(1, 'division', 'Product and Engineering', 'PE', null),
  people: unit(2, 'division', 'People and Operations', 'PO', null),
  platform: unit(3, 'department', 'Platform', 'PLT', 'product'),
  apps: unit(4, 'department', 'Customer Apps', 'CAP', 'product'),
  peopleTeam: unit(5, 'department', 'People Team', 'HRT', 'people'),
  workplace: unit(6, 'department', 'Finance and Workplace', 'FIN', 'people'),
  reliability: unit(7, 'team', 'Reliability', 'REL', 'platform'),
  design: unit(8, 'team', 'Design', 'DSN', 'apps'),
  quality: unit(9, 'team', 'Quality', 'QA', 'apps'),
};

export type SamplePersonKey =
  | 'morgan'
  | 'priya'
  | 'helena'
  | 'tomasz'
  | 'ines'
  | 'kofi'
  | 'mei'
  | 'rafael'
  | 'sana'
  | 'jonas'
  | 'aroha'
  | 'dmitri'
  | 'bao'
  | 'leila';

export interface SamplePerson {
  readonly id: UserId;
  readonly username: string;
  readonly displayName: string;
  readonly email: string;
  readonly jobTitle: string;
  readonly role: UserRole;
  /** The person's recorded manager; nobody for the two at the top. */
  readonly manager: SamplePersonKey | null;
  /** The one entry the person holds, at whichever level. */
  readonly unit: SampleOrgUnitKey;
}

/** The one domain every sample address is on: reserved, so it leads nowhere. */
export const SAMPLE_EMAIL_DOMAIN = 'orbit360.example';

function person(
  n: number,
  username: string,
  displayName: string,
  jobTitle: string,
  role: UserRole,
  manager: SamplePersonKey | null,
  place: readonly [
    SampleOrgUnitKey,
    (SampleOrgUnitKey | null)?,
    (SampleOrgUnitKey | null)?,
  ],
): SamplePerson {
  return {
    id: sampleId<UserId>('user', n),
    username,
    displayName,
    email: `${username}@${SAMPLE_EMAIL_DOMAIN}`,
    jobTitle,
    role,
    manager,
    // The deepest entry named: the ones above it are read from the list.
    unit: place[2] ?? place[1] ?? place[0],
  };
}

export const SAMPLE_PEOPLE: Readonly<Record<SamplePersonKey, SamplePerson>> = {
  morgan: person(
    1,
    'morgan.ellery',
    'Morgan Ellery',
    'Systems Administrator',
    'SUPER_ADMIN',
    null,
    ['people', 'workplace'],
  ),
  priya: person(
    2,
    'priya.castellan',
    'Priya Castellan',
    'HR Business Partner',
    'HR_ADMIN',
    'morgan',
    ['people', 'peopleTeam'],
  ),
  helena: person(
    3,
    'helena.brook',
    'Helena Brook',
    'Director of Product and Engineering',
    'MANAGER',
    null,
    ['product'],
  ),
  tomasz: person(
    4,
    'tomasz.vale',
    'Tomasz Vale',
    'Engineering Manager',
    'MANAGER',
    'helena',
    ['product', 'platform'],
  ),
  ines: person(
    5,
    'ines.okafor',
    'Ines Okafor',
    'Product Manager',
    'MANAGER',
    'helena',
    ['product', 'apps'],
  ),
  kofi: person(
    6,
    'kofi.mensah-reid',
    'Kofi Mensah-Reid',
    'Senior Engineer',
    'STAFF',
    'tomasz',
    ['product', 'platform'],
  ),
  mei: person(
    7,
    'mei.tanaka-wells',
    'Mei Tanaka-Wells',
    'Engineer',
    'STAFF',
    'tomasz',
    ['product', 'platform'],
  ),
  rafael: person(
    8,
    'rafael.duarte',
    'Rafael Duarte',
    'Engineer',
    'STAFF',
    'tomasz',
    ['product', 'platform'],
  ),
  sana: person(
    9,
    'sana.whitlock',
    'Sana Whitlock',
    'Reliability Engineer',
    'STAFF',
    'tomasz',
    ['product', 'platform', 'reliability'],
  ),
  jonas: person(
    10,
    'jonas.lindqvist',
    'Jonas Lindqvist',
    'Product Designer',
    'STAFF',
    'ines',
    ['product', 'apps', 'design'],
  ),
  aroha: person(
    11,
    'aroha.parata',
    'Aroha Parata',
    'Engineer',
    'STAFF',
    'ines',
    ['product', 'apps'],
  ),
  dmitri: person(
    12,
    'dmitri.volkov',
    'Dmitri Volkov',
    'Quality Analyst',
    'STAFF',
    'ines',
    ['product', 'apps', 'quality'],
  ),
  bao: person(
    13,
    'bao.nguyen-hart',
    'Bao Nguyen-Hart',
    'People Coordinator',
    'STAFF',
    'priya',
    ['people', 'peopleTeam'],
  ),
  leila: person(
    14,
    'leila.farrow',
    'Leila Farrow',
    'Finance Analyst',
    'STAFF',
    'morgan',
    ['people', 'workplace'],
  ),
};

export const SAMPLE_PERSON_KEYS = Object.keys(
  SAMPLE_PEOPLE,
) as readonly SamplePersonKey[];
