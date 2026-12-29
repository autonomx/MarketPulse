import { useMutation } from '@tanstack/react-query';
import { musicClient, type MusicRequest } from './api/musicClient';
import { TrashIcon } from './icons';
import { useRefresh } from './useMusic';

/** Puts every request away: what isn't finished is cancelled, and takes that weren't kept are thrown away. */
export function ClearTakes({ requests }: { requests: MusicRequest[] }) {
  const refresh = useRefresh();
  const clear = useMutation({ mutationFn: () => Promise.all(requests.map((request) => musicClient.dismiss(request.id))), onSettled: refresh });
  if (!requests.length) return null;
  const lost = requests.flatMap((request) => request.takes).filter((take) => !take.version_id && ['ready', 'making', 'waiting'].includes(take.state)).length;
  const ask = `Clear all takes? ${lost === 1 ? 'One take that you didn’t keep is' : `${lost} takes that you didn’t keep are`} thrown away. Kept takes stay in your library.`;
  return <button type="button" className="music-outline" aria-label="Clear the takes" disabled={clear.isPending} onClick={() => { if (!lost || window.confirm(ask)) clear.mutate(); }}><TrashIcon />Clear</button>;
}
