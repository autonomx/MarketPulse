/**
 * A person from head to foot: their portrait, and under it the body their portrait leaves off, in the same cloth. The
 * portrait's drawing stays the one owner of the face and the outfit; this adds sleeves, a coat or a robe, and boots.
 */
import { darker, INK, lighter, paint } from './paint';
import { PersonFigure, type PersonLook } from './PersonFigure';
import './StandingFigure.css';

/** Outfits that reach the ground. */
const ROBES = new Set(['priest', 'mage', 'scholar', 'healer', 'noble']);
const HALF = { slight: 21, average: 24, broad: 27, heavy: 31 } as const;

export function StandingFigure({ look, seed }: { look: PersonLook; seed: string }) {
  const line = INK[look.style];
  const cloth = paint(look.colour, '#7a5232');
  const trim = paint(look.trim, '#d9a83a');
  const half = HALF[look.build as 'average'] ?? HALF.average;
  const [left, right] = [50 - half, 50 + half];
  const isRobed = ROBES.has(look.outfit);
  const hem = isRobed ? 222 : 170;
  const boots = look.style === 'cyber' ? '#23262e' : '#3a261a';
  const trousers = look.style === 'cyber' ? '#2c3040' : '#4a3a30';
  const sleeve = (side: -1 | 1) => {
    const [shoulder, inner] = [50 + side * (half + 14), 50 + side * (half - 1)];
    return `M${shoulder} 104Q${shoulder + side * 5} 134 ${shoulder - side * 1} 158L${inner + side * 3} 160Q${inner + side * 4} 130 ${inner} 104Z`;
  };
  return (
    <span className="rpg-standing">
      <svg aria-hidden="true" viewBox="0 0 100 236">
        <path d={`M${left + 4} 160L${left + 6} 214H47V160ZM${right - 4} 160L${right - 6} 214H53V160Z`} fill={trousers} stroke={line} strokeWidth="2.2" />
        <path d={`M${left + 3} 204H48V228H${left - 3}Q${left - 4} 218 ${left + 5} 216ZM${right - 3} 204H52V228H${right + 3}Q${right + 4} 218 ${right - 5} 216Z`} fill={boots} stroke={line} strokeWidth="2.2" />
      </svg>
      <PersonFigure bare className="rpg-standing-bust" label="" look={look} seed={`standing-${seed}`} />
      <svg aria-hidden="true" viewBox="0 0 100 236">
        <path d={sleeve(-1)} fill={cloth} stroke={line} strokeWidth="2.2" />
        <path d={sleeve(1)} fill={darker(cloth, 0.16)} stroke={line} strokeWidth="2.2" />
        <path d={`M${left} 108H${right}L${right + 5} ${hem}Q50 ${hem + 8} ${left - 5} ${hem}Z`} fill={cloth} stroke={line} strokeWidth="2.2" />
        <path d={`M62 110H${right}L${right + 5} ${hem}Q${right - 6} ${hem + 4} 66 ${hem + 4}Q70 140 62 110Z`} fill="#000" opacity="0.18" />
        <path d={`M50 122V${hem + 3}M${left + 9} 126L${left + 5} ${hem}`} fill="none" stroke={darker(cloth, 0.32)} strokeWidth="2" />
        <path d={`M${left - 4.6} ${hem - 5}Q50 ${hem + 3} ${right + 4.6} ${hem - 5}`} fill="none" stroke={trim} strokeWidth="3.4" />
        <path d={`M${left} 112H${right}V122H${left}Z`} fill={darker(boots, 0.1)} stroke={line} strokeWidth="2" />
        <rect fill={trim} height="8" stroke={line} strokeWidth="1.4" width="11" x="44.5" y="113" />
        <path d={`M${50 - half - 13} 152h9q3 8 -3 12q-7 1 -7 -6ZM${50 + half + 13} 152h-9q-3 8 3 12q7 1 7 -6Z`} fill={lighter(boots, 0.2)} stroke={line} strokeWidth="2" />
      </svg>
    </span>
  );
}
