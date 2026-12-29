import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface SetupStep { id: string; title: string; content: ReactNode }

const tabId = (id: string) => `rpg-setup-tab-${id}`;
const panelId = (id: string) => `rpg-setup-panel-${id}`;

/**
 * The parts of a new campaign, one screen each. Every part stays in the page while another is shown,
 * so what was filled in is kept, and is still checked and sent.
 */
export function RpgSetupTabs({ shown, onShow, steps }: {
  shown: string;
  onShow: (id: string) => void;
  steps: SetupStep[];
}) {
  const tabs = useRef<HTMLDivElement>(null);
  const at = Math.max(0, steps.findIndex((step) => step.id === shown));
  const show = (to: number) => {
    onShow(steps[to].id);
    const tab = tabs.current?.children[to] as HTMLElement | undefined;
    tab?.focus();
    tab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const onKey = (event: KeyboardEvent) => {
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: steps.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    show((to + steps.length) % steps.length);
  };

  return (
    <div className="rpg-setup-steps">
      <div aria-label="New campaign steps" className="rpg-setup-tabs" onKeyDown={onKey} ref={tabs} role="tablist">
        {steps.map((step, index) => (
          <button
            aria-controls={panelId(step.id)}
            aria-selected={index === at}
            id={tabId(step.id)}
            key={step.id}
            onClick={() => show(index)}
            role="tab"
            tabIndex={index === at ? 0 : -1}
            type="button"
          >
            <span aria-hidden="true">{index + 1}</span>{step.title}
          </button>
        ))}
      </div>
      {steps.map((step, index) => (
        <section
          aria-labelledby={tabId(step.id)}
          className="rpg-setup-step"
          data-step={step.id}
          hidden={index !== at}
          id={panelId(step.id)}
          key={step.id}
          role="tabpanel"
        >
          {step.content}
          <div className="rpg-setup-step-foot">
            {index > 0 ? (
              <button className="rpg-secondary-button" onClick={() => show(index - 1)} type="button">Back</button>
            ) : null}
            {index < steps.length - 1 ? (
              <button className="rpg-secondary-button" onClick={() => show(index + 1)} type="button">
                Next: {steps[index + 1].title}
              </button>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
