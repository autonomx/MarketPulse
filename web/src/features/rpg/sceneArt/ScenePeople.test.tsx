import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { titleCard } from '../../../test/rpgTitleCards';
import { peopleOf } from '../opening/titlePeople';
import { ScenePeople } from './ScenePeople';

const look = { outfit: 'traveller' };
const hero = { ...titleCard('one').hero!, look };

describe('the people in the title\'s picture', () => {
  it.each([0, 1, 3])('stands the hero in front with %i companions, nobody at the same depth', (count) => {
    const companions = Array.from({ length: count }, (_, index) => ({ name: `Friend ${index}`, look }));
    const people = peopleOf(titleCard('one', { hero, companions }));
    const { container } = render(<ScenePeople light="night" people={people} />);
    const standing = [...container.querySelectorAll<HTMLElement>('.rpg-scene-people > span')];
    expect(standing).toHaveLength(count + 1);
    const depths = standing.map((one) => Number(one.style.zIndex));
    expect(depths).toEqual([...depths].sort((a, b) => b - a));
    expect(new Set(depths).size).toBe(count + 1);
    expect(standing.every((one) => one.querySelector('svg'))).toBe(true);
  });

  it('shows nobody whose look is not known', () => {
    expect(peopleOf(titleCard('one', { hero: null, companions: [] }))).toEqual([]);
  });
});
