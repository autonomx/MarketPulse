import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('./api/gateway', () => ({ api: { GET: (...args: unknown[]) => get(...args) } }));

import { describeKeyCheck, OpenRouterKeyCheck } from './OpenRouterKeyCheck';

afterEach(() => get.mockReset());

describe('OpenRouterKeyCheck', () => {
  it('says what OpenRouter reports about the workspace key, never the key', async () => {
    get.mockResolvedValue({
      response: { ok: true },
      data: { configured: true, masked: '***abcd', valid: true, message: 'OpenRouter accepts this key.', is_free_tier: true, usage_daily: 0 },
    });
    render(<OpenRouterKeyCheck />);
    fireEvent.click(screen.getByRole('button', { name: 'Check key' }));
    const status = await screen.findByRole('status');
    expect(get).toHaveBeenCalledWith('/api/settings/openrouter-key');
    expect(status.textContent).toContain('OpenRouter accepts this key.');
    expect(status.textContent).toContain('***abcd');
    expect(status.textContent).toContain('Free tier');
  });

  it('asks for a key when none is set', () => {
    expect(describeKeyCheck({ configured: false, message: 'No OpenRouter key is set. Add yours to use models.' })).toBe(
      'No OpenRouter key is set. Add yours to use models.',
    );
  });

  it('reports a failed check plainly', async () => {
    get.mockRejectedValue(new Error('offline'));
    render(<OpenRouterKeyCheck />);
    fireEvent.click(screen.getByRole('button', { name: 'Check key' }));
    expect((await screen.findByRole('status')).textContent).toBe('The key could not be checked.');
  });
});
