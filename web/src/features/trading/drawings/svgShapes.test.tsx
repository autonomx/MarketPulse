import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShapeElement } from './svgShapes';

describe('SVG drawing shapes', () => {
  it('keeps a text shape\'s own size and colour over the overlay stylesheet', () => {
    const { container } = render(
      <svg>
        <ShapeElement shape={{ kind: 'text', x: 1, y: 2, text: '🚀', fontSize: 48, fill: '#ffffff', stroke: 'none' }} index={0} />
        <ShapeElement shape={{ kind: 'text', x: 1, y: 2, text: 'plain' }} index={1} />
      </svg>,
    );
    const [emoji, plain] = Array.from(container.querySelectorAll('text'));
    expect(emoji.style.fontSize).toBe('48px');
    expect(emoji.style.fill).toBe('#ffffff');
    expect(emoji.style.stroke).toBe('none');
    expect(plain.getAttribute('style')).toBeNull();
  });

  it('drops the halo of text on its own box, over any theme (TVP-3.4)', () => {
    const { container } = render(
      <svg>
        <ShapeElement shape={{ kind: 'text', x: 1, y: 2, text: '69300.00', fill: '#ffffff', halo: false }} index={0} />
      </svg>,
    );
    expect(container.querySelector('text')!.style.stroke).toBe('none');
  });

  it('draws a picture into its box, keeping its proportions (FCV-5)', () => {
    const { container } = render(
      <svg>
        <ShapeElement shape={{ kind: 'image', x: 10, y: 20, width: 100, height: 50, href: 'data:image/png;base64,AAAA', hit: 'none' }} index={0} />
      </svg>,
    );
    const image = container.querySelector('image')!;
    expect(image.getAttribute('href')).toBe('data:image/png;base64,AAAA');
    expect([image.getAttribute('x'), image.getAttribute('y'), image.getAttribute('width'), image.getAttribute('height')]).toEqual(['10', '20', '100', '50']);
    expect(image.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
  });
});
