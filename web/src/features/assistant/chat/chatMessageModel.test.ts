import { describe, expect, it } from 'vitest';
import { AGENT_RUN_STARTED_TEXT, chatMessageDisplayContent } from './chatMessageModel';

const run = { agent_run: { run_id: '75e0a9ecf42a4b8ab259e4e6d2f15bc7', status: 'queued' } };

describe('chatMessageDisplayContent', () => {
  it('shows a stored Agent run start message in today\'s wording', () => {
    const queued = "Queued personal-assistant Agent run 75e0a9ecf42a4b8ab259e4e6d2f15bc7. I'll keep the run durable; send another Agent-mode message to steer it.";
    expect(chatMessageDisplayContent({ role: 'assistant', content: queued, metadata: run })).toBe(AGENT_RUN_STARTED_TEXT);
    const interim = 'On it: I started a personal assistant Agent run. Its progress and answer appear below; send another Agent-mode message to change course.';
    expect(chatMessageDisplayContent({ role: 'assistant', content: interim, metadata: run })).toBe(AGENT_RUN_STARTED_TEXT);
  });

  it('leaves every other message as written', () => {
    const steering = 'Steering sent to Agent run 75e0a9ecf42a4b8ab259e4e6d2f15bc7.';
    expect(chatMessageDisplayContent({ role: 'assistant', content: steering, metadata: run })).toBe(steering);
    const quoted = "Queued coding Agent run abc. I'll keep the run durable; send another Agent-mode message to steer it.";
    expect(chatMessageDisplayContent({ role: 'user', content: quoted, metadata: run })).toBe(quoted);
    expect(chatMessageDisplayContent({ role: 'assistant', content: quoted })).toBe(quoted);
  });
});
