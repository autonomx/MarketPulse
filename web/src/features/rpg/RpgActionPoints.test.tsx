import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { pricePointer, RpgActionPoints } from './RpgActionPoints';

function Turn({ left, offered }: { left: number; offered: boolean }) {
  return <>
    <RpgActionPoints left={left} most={8} />
    {offered ? <button type="button" {...pricePointer(4)}>Attack</button> : null}
  </>;
}

describe('RpgActionPoints', () => {
  it('shows what the button pointed at would take, and nothing of one that has gone', () => {
    const { rerender } = render(<Turn left={8} offered />);
    fireEvent.pointerEnter(screen.getByRole('button'));
    expect(screen.getByRole('status')).toHaveTextContent('takes 4');
    rerender(<Turn left={4} offered={false} />);
    expect(screen.getByRole('status')).not.toHaveTextContent('takes');
  });
});
