import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { storyApiClient, type StoryProject, type StoryVoiceCast, type StoryVoiceDesigns } from './api/storyClient';
import { StoryVoicesPanel } from './StoryVoicesPanel';

const project = { id: 'story-1', characters: [{ id: 'mara', name: 'Mara' }] } as unknown as StoryProject;

const NO_DESIGNS: StoryVoiceDesigns = { available: true, automatic: true, may_design: false, designs: [] };

function castWith(maraVoice: string, chosenBy: string, designs: StoryVoiceDesigns = NO_DESIGNS): StoryVoiceCast {
  return {
    designs,
    project_id: 'story-1',
    cast: [
      { speaker_id: 'narrator', name: 'The narrator', voice_id: 'default', voice_revision: 'service', chosen_by: 'auto' },
      { speaker_id: 'mara', name: 'Mara', voice_id: maraVoice, voice_revision: 'r1', chosen_by: chosenBy },
    ],
    voices: [
      { voice_id: 'default', name: "The narrator's voice", description: 'a clear storyteller', castable: true },
      { voice_id: 'asian-male', name: 'Asian male', description: 'a calm man', castable: true },
      { voice_id: 'rudeous', name: 'rudeous', description: '', castable: false },
    ],
  };
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><StoryVoicesPanel project={project} /></QueryClientProvider>);
}

afterEach(() => vi.restoreAllMocks());

describe('StoryVoicesPanel', () => {
  it('offers the whole library, the castable voices apart, and keeps a library voice the writer picks', async () => {
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'auto'));
    const choose = vi.spyOn(storyApiClient, 'chooseVoice').mockResolvedValue(castWith('rudeous', 'writer'));
    renderPanel();

    const select = await screen.findByLabelText("Mara's voice");
    const groups = within(select).getAllByRole('group');
    expect(groups.map((group) => group.getAttribute('label'))).toEqual(['Cast automatically', 'Your library']);
    expect(within(groups[1]).getByRole('option', { name: 'rudeous' })).toBeInTheDocument();
    expect(screen.getAllByText('Matched to the part')).toHaveLength(2);
    expect(screen.getByText('a calm man')).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'rudeous' } });
    await waitFor(() => expect(choose).toHaveBeenCalledWith('story-1', 'mara', 'rudeous'));
    expect(await screen.findByText('Your choice')).toBeInTheDocument();
    expect(screen.getByLabelText("Mara's voice")).toHaveValue('rudeous');
  });

  it('shows a part no castable voice suits as not cast, so the first library voice can still be picked', async () => {
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('', ''));
    const choose = vi.spyOn(storyApiClient, 'chooseVoice').mockResolvedValue(castWith('default', 'writer'));
    renderPanel();

    const select = await screen.findByLabelText("Mara's voice");
    expect(select).toHaveValue('');
    expect(within(select).getByRole('option', { name: 'The default voice (not cast)' })).toBeDisabled();
    expect(screen.getByText('Not cast')).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'default' } });
    await waitFor(() => expect(choose).toHaveBeenCalledWith('story-1', 'mara', 'default'));
  });

  it('lets a writer who may make voices generate one for a character or everyone, and switch the automatic mode', async () => {
    const mine: StoryVoiceDesigns = { available: true, automatic: true, may_design: true, designs: [] };
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'auto', mine));
    const generating: StoryVoiceDesigns = { ...mine, designs: [
      { speaker_id: 'mara', status: 'queued', description: '', inferred: false, error: '', has_voice: false, directions: '', can_go_back: false }] };
    const design = vi.spyOn(storyApiClient, 'designVoices').mockResolvedValue(castWith('asian-male', 'auto', generating));
    const automatic = vi.spyOn(storyApiClient, 'setVoiceDesignsAutomatic')
      .mockResolvedValue(castWith('asian-male', 'auto', { ...mine, automatic: false }));
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: 'Generate a voice for Mara' }));
    await waitFor(() => expect(design).toHaveBeenCalledWith('story-1', ['mara'], undefined));
    expect(await screen.findByRole('status')).toHaveTextContent('Generating a voice…');
    expect(screen.getByRole('button', { name: 'Generate a voice for Mara' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Generate for everyone' }));
    await waitFor(() => expect(design).toHaveBeenCalledWith('story-1', null, undefined));

    const toggle = screen.getByRole('button', { name: 'As characters join' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    await waitFor(() => expect(automatic).toHaveBeenCalledWith('story-1', false));
    await waitFor(() => expect(screen.getByRole('button', { name: 'As characters join' })).toHaveAttribute('aria-pressed', 'false'));
  });

  it('shows a voice of their own with how it was described, a failure with why, and nothing to a writer who may not', async () => {
    const designs: StoryVoiceDesigns = { available: true, automatic: true, may_design: true, designs: [
      { speaker_id: 'mara', status: 'ready', description: 'an old sailor, gravelly', inferred: true, error: '', has_voice: true, directions: '', can_go_back: false },
      { speaker_id: 'narrator', status: 'failed', description: '', inferred: false, error: 'no model', has_voice: false, directions: '', can_go_back: false }] };
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'designed', designs));
    const { unmount } = renderPanel();

    expect(await screen.findByText('Their own voice')).toBeInTheDocument();
    expect(screen.getByText(/Their own voice: an old sailor, gravelly \(age or gender guessed/)).toBeInTheDocument();
    expect(screen.getByText('Could not generate a voice: no model')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate again a voice for Mara' })).toBeEnabled();
    unmount();

    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'designed', { ...designs, may_design: false }));
    renderPanel();
    await screen.findByLabelText("Mara's voice");
    expect(screen.queryByRole('button', { name: /Generate/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Voices of their own')).not.toBeInTheDocument();
  });

  it('makes a voice again with what should change, kept for next time, and goes back to the previous voice', async () => {
    const designs: StoryVoiceDesigns = { available: true, automatic: true, may_design: true, designs: [
      { speaker_id: 'mara', status: 'ready', description: 'an old sailor, gravelly', inferred: false, error: '', has_voice: true,
        directions: 'older', can_go_back: true }] };
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'designed', designs));
    const again: StoryVoiceDesigns = { ...designs, designs: [{ ...designs.designs[0], status: 'queued', can_go_back: false }] };
    const design = vi.spyOn(storyApiClient, 'designVoices').mockResolvedValue(castWith('asian-male', 'designed', again));
    const previous = vi.spyOn(storyApiClient, 'previousVoice')
      .mockResolvedValue(castWith('asian-male', 'designed', { ...designs, designs: [{ ...designs.designs[0], can_go_back: false }] }));
    const { unmount } = renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: "Use Mara's previous voice" }));
    await waitFor(() => expect(previous).toHaveBeenCalledWith('story-1', 'mara'));
    await waitFor(() => expect(screen.queryByRole('button', { name: "Use Mara's previous voice" })).not.toBeInTheDocument());
    unmount();

    renderPanel();
    const toggle = await screen.findByRole('button', { name: 'Generate again a voice for Mara' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    const field = screen.getByLabelText("What should change in Mara's voice?");
    expect(field).toHaveValue('older');
    fireEvent.change(field, { target: { value: '  older, and slower  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await waitFor(() => expect(design).toHaveBeenCalledWith('story-1', ['mara'], 'older, and slower'));
    expect(screen.queryByLabelText("What should change in Mara's voice?")).not.toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('Generating a voice…');
  });

  it('says when directions were refused', async () => {
    const designs: StoryVoiceDesigns = { available: true, automatic: true, may_design: true, designs: [
      { speaker_id: 'mara', status: 'ready', description: 'an old sailor', inferred: false, error: '', has_voice: true,
        directions: '', can_go_back: false }] };
    vi.spyOn(storyApiClient, 'voiceCast').mockResolvedValue(castWith('asian-male', 'designed', designs));
    vi.spyOn(storyApiClient, 'designVoices').mockRejectedValue(new Error('voice_directions_refused'));
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: 'Generate again a voice for Mara' }));
    fireEvent.change(screen.getByLabelText("What should change in Mara's voice?"), { target: { value: 'sound like a famous actor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    expect(await screen.findByText(/Those directions cannot be used/)).toBeInTheDocument();
  });
});
