import { useQuery } from '@tanstack/react-query';
import { SongCredits } from '../../shared/SongCredits';
import { musicClient, musicKeys } from './api/musicClient';

/** The makers' links beside songs of the library that another workspace chooses or plays. */
export function LibraryCredits() {
  // No word of a failure: without the Music Studio there is nobody to name.
  const engine = useQuery({ queryKey: musicKeys.engine, queryFn: () => musicClient.engine(), retry: false, staleTime: 60_000 });
  return <SongCredits credits={engine.data?.credits} />;
}
