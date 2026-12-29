import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsSection } from './SettingsPrimitives';
import { resetSettingsSectionTabsForTests, SettingsSectionTabs, SettingsTab } from './SettingsSectionTabs';

afterEach(() => resetSettingsSectionTabsForTests());

function Page({ categoryId = 'appearance', withSessions = true }: { categoryId?: string; withSessions?: boolean }) {
  return (
    <SettingsSectionTabs key={categoryId} categoryId={categoryId}>
      <h2>Page</h2>
      <SettingsSection title="Theme palette"><p>palette body</p></SettingsSection>
      <SettingsTab label="Avatars"><p>avatar body</p></SettingsTab>
      <SettingsSection title="Desktop Companion (experimental)" tabLabel="Desktop Companion">
        <p>companion body</p>
        <SettingsSection title="Nested part"><p>nested body</p></SettingsSection>
      </SettingsSection>
      {withSessions ? <SettingsSection title="Signed-in sessions"><p>sessions body</p></SettingsSection> : null}
    </SettingsSectionTabs>
  );
}

const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

describe('settings section tabs', () => {
  it('makes each top-level section a tab, in page order, and shows only the chosen one', () => {
    render(<Page />);

    expect(screen.getByRole('tablist', { name: 'Settings sections' })).toBeInTheDocument();
    expect(tabNames()).toEqual(['Theme palette', 'Avatars', 'Desktop Companion', 'Signed-in sessions']);
    expect(screen.getByRole('tab', { name: 'Theme palette' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('palette body')).toBeVisible();
    expect(screen.getByText('companion body')).not.toBeVisible();

    fireEvent.click(screen.getByRole('tab', { name: 'Desktop Companion' }));
    expect(screen.getByText('companion body')).toBeVisible();
    // A section inside a tab is part of it, not a tab of its own.
    expect(screen.getByText('nested body')).toBeVisible();
    expect(screen.getByText('palette body')).not.toBeVisible();
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', screen.getByRole('tab', { selected: true }).id);
  });

  it('returns to the tab last open in a category', () => {
    const { unmount } = render(<Page />);
    fireEvent.click(screen.getByRole('tab', { name: 'Avatars' }));
    unmount();

    render(<Page />);
    expect(screen.getByRole('tab', { name: 'Avatars' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('avatar body')).toBeVisible();
  });

  it('shows the first tab when the remembered one is not on the page', () => {
    const { rerender } = render(<Page />);
    fireEvent.click(screen.getByRole('tab', { name: 'Signed-in sessions' }));
    rerender(<Page withSessions={false} />);

    expect(tabNames()).toEqual(['Theme palette', 'Avatars', 'Desktop Companion']);
    expect(screen.getByText('palette body')).toBeVisible();
  });

  it('shows a lone section without tabs', () => {
    render(
      <SettingsSectionTabs categoryId="diagnostics">
        <SettingsSection title="System summary"><p>summary body</p></SettingsSection>
      </SettingsSectionTabs>,
    );

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    expect(screen.getByText('summary body')).toBeVisible();
  });
});
