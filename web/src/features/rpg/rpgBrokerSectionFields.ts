import { CONDITIONS, nextId, text } from './rpgPlaySectionBasics';
import type { PlayRows } from './rpgPlaySectionFields';

const GRADES: PlayRows = {
  fields: [
    { key: 'id', label: 'Grade id', kind: 'text' },
    { key: 'label', label: 'Called (the world\u2019s word: F, a known hand, street cred \u2026)', kind: 'text' },
    { key: 'renown', label: 'Renown it starts at (the first: 0; rising)', kind: 'number', min: 0, max: 100000 },
    { key: 'level', label: 'Hero level its work is made for (rising)', kind: 'number', min: 1, max: 50 },
    { key: 'test', label: 'Promotion to it asks a test job (certified only)', kind: 'bool' },
  ],
  blank: (siblings) => ({ id: nextId('grade', siblings, 'id'), label: '', renown: siblings.length ? 10 * siblings.length : 0,
    level: siblings.length + 1, test: false }),
  title: (row) => text(row.label, text(row.id, 'New grade')),
  add: 'Add grade',
};

const PERKS: PlayRows = {
  fields: [
    { key: 'kind', label: 'Perk', kind: 'select', options: [
      ['discount', 'A shop sells to members for less'], ['access', 'Members are let into restricted places'],
      ['intel', 'A job\u2019s notice tells what scouting would learn'],
    ] },
    { key: 'grade', label: 'From grade (id)', kind: 'text' },
    { key: 'shop_id', label: 'Shop (discount)', kind: 'ref', refs: ['people'], optional: 'None' },
    { key: 'percent', label: 'Less by percent (discount, at most 20)', kind: 'number', min: 1, max: 20 },
    { key: 'location_ids', label: 'Places (access: ids, comma separated)', kind: 'tags' },
  ],
  blank: () => ({ kind: 'intel', grade: '', shop_id: '', percent: 10, location_ids: [] }),
  title: (row) => `${text(row.kind, 'perk')} from ${text(row.grade, '?')}`,
  add: 'Add perk',
};

const BROKER_JOBS: PlayRows = {
  fields: [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'notice', label: 'Its notice', kind: 'textarea' },
    { key: 'grade', label: 'Grade (id)', kind: 'text' },
    { key: 'conditions', label: 'What it takes (a step each)', kind: 'list', rows: CONDITIONS },
    { key: 'report', label: 'Ends with a report to the broker', kind: 'bool' },
    { key: 'pay', label: 'Pay in meals (0: by its grade)', kind: 'number', min: 0, max: 5000 },
    { key: 'payer', label: 'Paid by (a treasury or person\u2019s account; blank: paid in full, from no one\u2019s purse)', kind: 'text' },
    { key: 'lapse_days', label: 'Days a listing lasts', kind: 'number', min: 1, max: 60 },
    { key: 'deadline_hours', label: 'Deadline in hours (blank: none)', kind: 'number', min: 1, max: 1440, nullable: true },
    { key: 'quiet', label: 'Quiet (no one may see it done)', kind: 'bool' },
    { key: 'test', label: 'A promotion\u2019s test', kind: 'bool' },
    { key: 'id', label: 'Job id', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('job', siblings, 'id'), title: '', notice: '', grade: '', conditions: [CONDITIONS.blank([])],
    report: true, pay: 0, payer: '', lapse_days: 7, deadline_hours: null, quiet: false, test: false }),
  title: (row) => text(row.title, 'New job'),
  add: 'Add job',
};

/** Brokers of paid work (guilds-and-fixers.md, 16): a guild, a fixer, a notice board; their ladder, joining, perks
 * and authored jobs. Its people must answer for its group (the world's group members). */
export const BROKERS: PlayRows = {
  fields: [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'group_id', label: 'Group (id)', kind: 'text' },
    { key: 'keeper_ids', label: 'Kept by (people\u2019s ids, comma separated)', kind: 'tags' },
    { key: 'worker_ids', label: 'Its workers (ids, comma separated)', kind: 'tags' },
    { key: 'location_ids', label: 'Its places (ids, comma separated; none: by message)', kind: 'tags' },
    { key: 'serves', label: 'Settlements it serves (ids; blank: its own)', kind: 'tags' },
    { key: 'channel', label: 'Work is found', kind: 'select', options: [
      ['board', 'On a board'], ['keeper', 'From its keeper'], ['message', 'By message'],
    ] },
    { key: 'cut', label: 'Its cut of the pay, percent (0\u201330)', kind: 'number', min: 0, max: 30 },
    { key: 'open_jobs', label: 'Non-members may take its lowest jobs', kind: 'bool' },
    { key: 'rivals', label: 'Rivals (broker ids, comma separated)', kind: 'tags' },
    { key: 'ladder', label: 'Its grades', kind: 'group', fields: [
      { key: 'kind', label: 'Grades are', kind: 'select', options: [['certified', 'Given (promotions)'], ['reputed', 'Earned by name']] },
      { key: 'grades', label: 'Lowest first, 3 to 10', kind: 'list', rows: GRADES },
      { key: 'story_from', label: 'Story jobs from grade (id; blank: none)', kind: 'text' },
    ], blank: () => ({ kind: 'certified', grades: [GRADES.blank([]), GRADES.blank([{}]), GRADES.blank([{}, {}])], story_from: '' }) },
    { key: 'joining', label: 'Joining asks', kind: 'group', fields: [
      { key: 'fee', label: 'A fee in meals', kind: 'number', min: 0, max: 1000 },
      { key: 'test', label: 'A test job', kind: 'bool' },
      { key: 'introduction', label: 'An introduction by a member', kind: 'bool' },
      { key: 'standing', label: 'Standing neutral or better with the group', kind: 'bool' },
      { key: 'level', label: 'At least this level', kind: 'number', min: 0, max: 50 },
    ], blank: () => ({ fee: 0, test: false, introduction: false, standing: false, level: 0 }) },
    { key: 'perks', label: 'Perks', kind: 'list', rows: PERKS },
    { key: 'jobs', label: 'Its own jobs', kind: 'list', rows: BROKER_JOBS },
    { key: 'id', label: 'Broker id (broker:\u2026)', kind: 'text' },
  ],
  blank: (siblings) => ({ id: nextId('broker:new', siblings, 'id'), name: '', group_id: '', keeper_ids: [], worker_ids: [],
    location_ids: [], serves: [], channel: 'board', cut: 10, open_jobs: true, rivals: [],
    ladder: { kind: 'certified', grades: [GRADES.blank([]), GRADES.blank([{}]), GRADES.blank([{}, {}])], story_from: '' },
    joining: { fee: 0, test: false, introduction: false, standing: false, level: 0 }, perks: [], words: {}, sources: {},
    jobs: [] }),
  title: (row) => text(row.name, 'New broker'),
  add: 'Add broker',
};
