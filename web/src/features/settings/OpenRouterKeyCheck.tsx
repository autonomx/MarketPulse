/** Asks OpenRouter about this workspace's own key (cloud hosting plan 5.1): set or not, and what it has left. */
import { useState } from 'react';
import { api } from './api/gateway';

type KeyCheck = {
  configured: boolean;
  masked?: string;
  valid?: boolean | null;
  message?: string;
  is_free_tier?: boolean | null;
  limit?: number | null;
  limit_remaining?: number | null;
  usage?: number | null;
  usage_daily?: number | null;
};

export function describeKeyCheck(check: KeyCheck): string {
  const parts = [check.message || (check.configured ? 'A key is set.' : 'No key is set.')];
  if (check.masked) parts.push(`Key ${check.masked}.`);
  if (check.is_free_tier === true) parts.push('Free tier: free models only, with a daily request limit.');
  if (typeof check.limit_remaining === 'number') parts.push(`Credit left: ${check.limit_remaining}.`);
  if (typeof check.usage_daily === 'number') parts.push(`Spent today: ${check.usage_daily}.`);
  return parts.join(' ');
}

export function OpenRouterKeyCheck() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try {
      const { data, response } = await api.GET('/api/settings/openrouter-key');
      setMessage(response.ok && data ? describeKeyCheck(data) : 'The key could not be checked.');
    } catch {
      setMessage('The key could not be checked.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="openrouter-key-check">
      <button type="button" className="settings-secondary-button" disabled={busy} onClick={() => void check()}>
        {busy ? 'Checking...' : 'Check key'}
      </button>
      {message ? <small role="status">{message}</small> : null}
    </span>
  );
}
