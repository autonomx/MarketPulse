/** Whether a panel beside the manuscript is folded into a rail; the choice lasts between visits. */
import { useState } from 'react';

export function useFolded(storageKey: string): [boolean, (folded: boolean) => void] {
  const [folded, setFolded] = useState(() => storedFolded(storageKey));
  const fold = (next: boolean) => {
    setFolded(next);
    try {
      window.localStorage.setItem(storageKey, next ? 'yes' : 'no');
    } catch {
      // a private window: the panel stays as it is for the page
    }
  };
  return [folded, fold];
}

function storedFolded(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === 'yes';
  } catch {
    return false;
  }
}
