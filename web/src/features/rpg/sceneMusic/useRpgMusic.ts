import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveCallOpen } from '../../assistant';
import { campaignMusicKey, rpgMusicClient, type RpgCampaignMusic, type RpgMusicPiece } from '../api/rpgMusicClient';
import { useRpgSpeaking } from '../rpgVoices';
import { createMusicPlayer, type MusicPlayer } from '../../../shared/musicPlayer';
import { useListening } from './listening';
import { LOUDNESS, useRpgMusicSettings } from './rpgMusicSettings';

/** Out of sight this long, the music fades out. */
const AWAY_MS = 60_000;
/** A page that leaves gives the next one this long to go on with the music (the title gives way to the story). */
const HAND_OVER_MS = 2200;
const NONE: RpgMusicPiece[] = [];

// One player for the RPG's pages, so the title's theme fades into the story's music.
let player: MusicPlayer | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
let users = 0;
let lastLoudness = 0;

function take(): MusicPlayer {
  clearTimeout(closing);
  users += 1;
  player ??= createMusicPlayer({ audio: () => new Audio() });
  return player;
}

function giveBack(): void {
  users -= 1;
  if (users) return;
  player?.update({ pieces: [], cues: [], loudness: lastLoudness, voice: false, away: true });
  closing = setTimeout(() => {
    player?.close();
    player = null;
  }, HAND_OVER_MS);
}

function useAway(): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') timer = setTimeout(() => setAway(true), AWAY_MS);
      else setAway(false);
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return away;
}

/** Plays what fits ``cues`` for as long as it is shown; whether there is anything to hear for them, and the
 *  links its makers ask for. */
export function useRpgMusic(campaignId: string, cues: string[]): { hasMusic: boolean; credits: RpgCampaignMusic['credits'] | undefined } {
  const settings = useRpgMusicSettings();
  // No retry and no word of a failure: a campaign without its music is only silent.
  const campaign = useQuery({
    queryKey: campaignMusicKey(campaignId), queryFn: () => rpgMusicClient.campaign(campaignId), retry: false, staleTime: 60_000,
  });
  const pieces = campaign.data?.pieces ?? NONE;
  const speaking = useRpgSpeaking() !== null;
  const calling = useLiveCallOpen();
  const listening = useListening();
  const away = useAway() || listening;
  const played = useRef<MusicPlayer | null>(null);
  const cueWords = cues.join(' ');
  const loudness = settings.on ? LOUDNESS[settings.loudness] : 0;
  const hasMusic = pieces.some((piece) => cues.includes(piece.cue));

  useEffect(() => {
    const mine = take();
    played.current = mine;
    const touched = () => mine.touched();
    const acts = ['pointerdown', 'pointerup', 'keydown'] as const;
    for (const act of acts) window.addEventListener(act, touched, { capture: true, passive: true });
    return () => {
      for (const act of acts) window.removeEventListener(act, touched, { capture: true });
      played.current = null;
      giveBack();
    };
  }, []);

  useEffect(() => {
    lastLoudness = loudness;
    played.current?.update({ pieces, cues: cueWords.split(' '), loudness, voice: speaking || calling, away });
  }, [away, calling, cueWords, loudness, pieces, speaking]);

  // An evening at an inn: a song of the hero's deed may be due since the last one.
  const isEvening = cues[0] === 'song';
  const { refetch } = campaign;
  useEffect(() => {
    if (isEvening) void refetch();
  }, [isEvening, refetch]);

  return { hasMusic, credits: campaign.data?.credits };
}
