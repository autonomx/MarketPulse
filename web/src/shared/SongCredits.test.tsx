import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SongCredits } from './SongCredits';

it('links to every maker, and is nothing without one', () => {
  const page = render(<SongCredits credits={[{ text: 'One', url: 'https://one.example' }, { text: 'Two', url: 'https://two.example' }]} />);
  expect(page.container).toHaveTextContent('Songs made with One, Two');
  expect(screen.getByRole('link', { name: 'Two' })).toHaveAttribute('href', 'https://two.example');
  page.rerender(<SongCredits credits={[]} />);
  expect(page.container).toBeEmptyDOMElement();
  page.rerender(<SongCredits credits={undefined} />);
  expect(page.container).toBeEmptyDOMElement();
});
