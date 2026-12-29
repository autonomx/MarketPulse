import { describe, expect, it } from 'vitest';
import { entryOf, placeLine, playedLine } from './openingWords';
import { titleCard } from '../../../test/rpgTitleCards';

describe('the title screen\'s words', () => {
  it('says where and when the hero stands, and leaves out what the campaign doesn\'t say', () => {
    expect(placeLine({ place: 'Rusty Flagon Tavern', day: 4, part_of_day: 'evening' })).toBe('Rusty Flagon Tavern · Day 4, evening');
    expect(placeLine({ place: '', day: 4, part_of_day: '' })).toBe('Day 4');
    expect(placeLine({ place: '', day: null, part_of_day: '' })).toBe('');
  });

  it('counts the days since by the calendar', () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
    const played = (day: number, hour: number) => new Date(at(day, hour)).toISOString();
    expect(playedLine(played(24, 1), at(24, 23))).toBe('You played today.');
    expect(playedLine(played(23, 23), at(24, 1))).toBe('You played yesterday.');
    expect(playedLine(played(19, 12), at(24, 1))).toBe('You played 5 days ago.');
    expect(playedLine('', at(24, 1))).toBe('');
  });

  it('hands the play screen the campaign\'s id, its title and when it was last played', () => {
    expect(entryOf(titleCard('one', { last_played: '2026-12-24T10:00:00Z' })))
      .toEqual({ id: 'one', title: 'Campaign one', lastPlayedMs: Date.parse('2026-12-24T10:00:00Z') });
    expect(entryOf(titleCard('one', { last_played: '' }))).toEqual({ id: 'one', title: 'Campaign one' });
  });
});
