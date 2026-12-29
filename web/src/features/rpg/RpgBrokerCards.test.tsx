import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RpgBrokerCards, buildBrokerCards } from './RpgBrokerCards';

const SESSION = {
  brokers: [
    {
      id: 'broker:guild', name: "the Wayfarers' Guild", here: true, member: true, grade: 'E', standing: 'halfway to D',
      promotion: 'D: once the test is passed',
      words: { grade: 'rank', board: 'request board', report: 'report', member: 'registered' },
      board: {
        jobs: [
          { job_id: 'broker:guild|a', title: 'Wolves on the east road', notice: 'Two wolves.', pay: '30 silver, less a cut of 10%', intel: 'Scouting says: 2 × Echo Wolf, level 3.', grade: 'e', label: 'E', taken: '' },
          { job_id: 'broker:guild|b', title: 'A lost ring', grade: 'f', label: 'F', taken: 'others' },
        ],
        previews: [{ opportunity_id: 'pressure:x', title: 'Trouble in the hills' }],
      },
      held: [{ job_id: 'broker:guild|c', quest_id: 'q', title: 'Rats in the cellar', reportable: true, owed: false }],
      requests: [
        { request: 'take', label: 'Take the request: Wolves on the east road', command: 'I take the request: Wolves on the east road.',
          card: { family: 'broker', target_id: 'broker:take:broker:guild|a' } },
        { request: 'leave', label: "Leave the Wayfarers' Guild", command: "I leave the Wayfarers' Guild.", card: {} },
      ],
    },
    { name: 'No id' },
    { id: 'broker:fixer', name: 'Kessick', member: false, words: { member: 'on her books' } },
  ],
};

describe('RpgBrokerCards', () => {
  it('reads the player view: standing in words, the board as seen, held jobs and the requests a turn accepts', () => {
    const [guild, fixer, ...rest] = buildBrokerCards(SESSION as never);
    expect(rest).toEqual([]);
    expect(guild.grade).toBe('E');
    expect(guild.jobs.map((job) => [job.title, job.grade, job.taken])).toEqual([
      ['Wolves on the east road', 'E', false], ['A lost ring', 'F', true]]);
    expect(guild.previews).toEqual(['Trouble in the hills']);
    expect(guild.held[0]).toMatchObject({ title: 'Rats in the cellar', reportable: true });
    expect(guild.requests.map((request) => request.request)).toEqual(['take', 'leave']);
    expect(fixer).toMatchObject({ member: false, jobs: [], requests: [] });
    expect(buildBrokerCards(undefined)).toEqual([]);
  });

  it('shows the world\'s own words and plays a request as a turn', () => {
    const onRequest = vi.fn();
    const { container } = render(<RpgBrokerCards cards={buildBrokerCards(SESSION as never)} onRequest={onRequest} />);
    expect(container.textContent).toContain('rank: E (halfway to D)');
    expect(container.textContent).toContain('Above your rank: Trouble in the hills');
    expect(screen.getByText('Not on her books.')).toBeTruthy();
    expect(screen.getByText('ready to report')).toBeTruthy();
    expect(screen.getByText('Pays 30 silver, less a cut of 10%.')).toBeTruthy();
    expect(screen.getByText('Scouting says: 2 × Echo Wolf, level 3.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Take the request: Wolves on the east road' }));
    expect(onRequest).toHaveBeenCalledWith('I take the request: Wolves on the east road.',
      { family: 'broker', target_id: 'broker:take:broker:guild|a' });
  });

  it('shows nothing when the hero knows no broker', () => {
    const { container } = render(<RpgBrokerCards cards={[]} />);
    expect(container.innerHTML).toBe('');
  });
});
