import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StoryTopBar } from './StoryTopBar';

function renderBar(premise: string) {
  return render(
    <StoryTopBar
      title="Infinite Money Glitch"
      premise={premise}
      providerLabel="Omnix LLM"
      wordCount={1819}
      chapterCount={1}
      canPersistStory
      canTrash
      saveFeedback={null}
      onSave={vi.fn()}
      onExport={vi.fn()}
      onNarrate={vi.fn()}
      onTrash={vi.fn()}
    />,
  );
}

describe('StoryTopBar', () => {
  it('folds a long premise to two lines and opens it on More', () => {
    const premise = 'Ehsan discovers that he can see five minutes into the future. He sets out to become rich by day trading, but is careful not to look suspicious by winning too often.';
    renderBar(premise);
    const text = screen.getByText(premise);
    expect(text).toHaveAttribute('data-expanded', 'false');
    expect(text).toHaveAttribute('title', premise);

    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(text).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows a short premise without a toggle', () => {
    renderBar('A heist in a floating city.');
    expect(screen.getByText('A heist in a floating city.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });
});
