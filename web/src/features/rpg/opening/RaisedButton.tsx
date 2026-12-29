import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

export interface RaisedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  /** The page's one large button; the others are small. */
  large?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** A gold button with a thick lower edge that sinks when it is pressed (opening-screen.md, 1.5). */
export function RaisedButton({ children, className = '', large = false, type = 'button', ...rest }: RaisedButtonProps) {
  return (
    <button {...rest} type={type} className={`rpg-opening-gold${large ? ' rpg-opening-gold-large' : ''} ${className}`.trim()}>
      <i aria-hidden="true" />
      <span>{children}</span>
      {large ? <svg aria-hidden="true" viewBox="0 0 18 18" width="22" height="22"><path d="M6 2.5l6.5 6.5L6 15.5" fill="none" stroke="currentColor" strokeWidth="3" /></svg> : null}
    </button>
  );
}
