import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { renderWithProviders } from '../../test/renderWithProviders';
import { rpgSessionClient } from './api/rpgSessionClient';
import { RpgSavePoints } from './RpgSavePoints';

const SAVE_POINTS = {
  ok: true,
  session_id: 'session-live',
  save_points: [{ name: 'Before the gate', revision: 4, created_at: '2026-10-25T08:00:00Z' }],
};

function openSavePoints(onReturned = vi.fn()) {
  renderWithProviders(<RpgSavePoints isPending={false} liveSessionId="session-live" onReturned={onReturned} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save points' }));
  return onReturned;
}

describe('RpgSavePoints', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('has nothing to open without a campaign', () => {
    renderWithProviders(<RpgSavePoints isPending={false} liveSessionId="" onReturned={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Save points' })).toBeDisabled();
  });

  it('names this moment a save point and lists it', async () => {
    vi.spyOn(rpgSessionClient, 'listRpgSavePoints').mockResolvedValue({ ...SAVE_POINTS, save_points: [] });
    const create = vi.spyOn(rpgSessionClient, 'createRpgSavePoint').mockResolvedValue(SAVE_POINTS);
    openSavePoints();
    expect(await screen.findByText('No save points yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name this moment' }), { target: { value: ' Before the gate ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save here' }));

    const list = await screen.findByRole('list', { name: 'Your save points' });
    expect(create).toHaveBeenCalledWith('session-live', 'Before the gate');
    expect(within(list).getByText('Before the gate')).toBeInTheDocument();
    expect(await screen.findByText('Saved as “Before the gate”.')).toBeInTheDocument();
  });

  it('returns to a save point as a turn, closes, and says where the campaign is', async () => {
    vi.spyOn(rpgSessionClient, 'listRpgSavePoints').mockResolvedValue(SAVE_POINTS);
    const rewind = vi.spyOn(rpgSessionClient, 'rewindRpgSession').mockResolvedValue({} as never);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onReturned = openSavePoints();
    fireEvent.click(await screen.findByRole('button', { name: 'Return here' }));

    await waitFor(() => expect(onReturned).toHaveBeenCalledTimes(1));
    expect(rewind).toHaveBeenCalledWith('session-live', 'Before the gate');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Returned to “Before the gate”.');
    expect(screen.getByRole('button', { name: 'Save points' })).toHaveFocus();
  });

  it('tells the player why a save point was refused', async () => {
    vi.spyOn(rpgSessionClient, 'listRpgSavePoints').mockResolvedValue({ ...SAVE_POINTS, save_points: [] });
    vi.spyOn(rpgSessionClient, 'createRpgSavePoint').mockRejectedValue(new ApiError(409, JSON.stringify({
      detail: { ok: false, error: 'save_points_full', message: 'A campaign keeps at most 20 save points.' },
    })));
    openSavePoints();
    fireEvent.change(await screen.findByRole('textbox', { name: 'Name this moment' }), { target: { value: 'One more' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save here' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A campaign keeps at most 20 save points.');
  });

  it('closes on Escape and gives the focus back', async () => {
    vi.spyOn(rpgSessionClient, 'listRpgSavePoints').mockResolvedValue(SAVE_POINTS);
    openSavePoints();
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Save points' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save points' })).toHaveFocus();
  });
});
