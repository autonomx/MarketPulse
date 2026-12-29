/**
 * Music under a page: two audio elements that fade into each other, lowered while somebody speaks. The game's music
 * (docs/rpg/design/music.md, 6; features/rpg/sceneMusic/useRpgMusic.ts) and a story's (features/storyteller/useStoryMusic.ts)
 * use it. It knows nothing of the page: the hook tells it what is going on, and it plays the piece that fits. Its clock,
 * its timers, its chance and its audio elements are passed in, so its tests need none of them.
 */
/** A piece of music and the moment it is for. The cues `song`, `fight` and `boss` are the game's and have ways of their own. */
export interface MusicPiece { id: string; cue: string; url: string }

const FADE_MS = 2000;
/** To and from a fight. */
const FIGHT_FADE_MS = 500;
const DUCK_MS = 400;
/** What is left of the music under a voice. */
const UNDER_A_VOICE = 0.25;
const STEP_MS = 50;
/** A piece that couldn't be played is left out this long: the server may only have been away for a moment. */
export const BROKEN_MS = 5 * 60_000;
/** After a song, the inn's own music plays this long before the next one. */
export const REST_MS = 4 * 60_000;

export interface MusicSituation {
  pieces: MusicPiece[];
  /** The moment's cues, the best first (`rules/places/music.py`). */
  cues: string[];
  /** 0 to 1; 0 while music is off, which silences it at once. For music that ends, take its cues away: it fades. */
  loudness: number;
  /** Somebody speaks: the music is lowered. */
  voice: boolean;
  /** The page has been out of sight for a while: silence until it is back. */
  away: boolean;
}

export interface MusicAudio {
  src: string;
  volume: number;
  currentTime: number;
  play: () => Promise<void>;
  pause: () => void;
  onended: ((this: GlobalEventHandlers, event: Event) => unknown) | null;
  onerror: OnErrorEventHandler;
}

export interface MusicPlayerOptions {
  audio: () => MusicAudio;
  now?: () => number;
  random?: () => number;
  every?: (run: () => void, ms: number) => () => void;
  after?: (run: () => void, ms: number) => () => void;
}

export interface MusicPlayer {
  update: (next: MusicSituation) => void;
  /** The player clicked or pressed a key: from then on a page may make sound. */
  touched: () => void;
  close: () => void;
}

interface Deck {
  audio: MusicAudio;
  piece: MusicPiece | null;
  level: number;
  target: number;
  fadeMs: number;
  /** The browser refused to play before the first click. */
  blocked: boolean;
}

const SILENCE: MusicSituation = { pieces: [], cues: [], loudness: 0, voice: false, away: false };
const isFight = (cue: string | undefined) => cue === 'fight' || cue === 'boss';

const everyWindow = (run: () => void, ms: number) => {
  const timer = setInterval(run, ms);
  return () => clearInterval(timer);
};
const afterWindow = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

/** One step of ``from`` towards ``to``, when the whole way takes ``fullMs``. */
function towards(from: number, to: number, ms: number, fullMs: number): number {
  const step = ms / fullMs;
  return from < to ? Math.min(to, from + step) : Math.max(to, from - step);
}

/** The next piece of a cue: a song in the order given, the one heard longest ago; else by chance, never the last again. */
function nextOf(cue: string, of: MusicPiece[], heard: Map<string, number>, random: () => number): MusicPiece {
  const last = [...of].sort((a, b) => (heard.get(a.id) ?? 0) - (heard.get(b.id) ?? 0));
  if (cue === 'song' || of.length < 2) return last[0];
  const fresh = heard.has(last[last.length - 1].id) ? last.slice(0, -1) : last;
  return fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))];
}

export function createMusicPlayer({
  audio, now = () => performance.now(), random = Math.random, every = everyWindow, after = afterWindow,
}: MusicPlayerOptions): MusicPlayer {
  let situation = SILENCE;
  let playing: Deck | null = null;
  let duck = 1;
  let restUntil = 0;
  let stepped = 0;
  let stopSteps: (() => void) | null = null;
  let stopRest: (() => void) | null = null;
  let closed = false;
  const decks = [0, 1].map(() => {
    const deck: Deck = { audio: audio(), piece: null, level: 0, target: 0, fadeMs: FADE_MS, blocked: false };
    deck.audio.onended = () => ended(deck);
    deck.audio.onerror = () => fail(deck);
    return deck;
  });
  const broken = new Map<string, number>();  // when each piece couldn't be played
  const heard = new Map<string, number>();  // when each piece was last begun, as a count
  let begun = 0;

  /** What fits now; ``over``: what was playing has come to its end. */
  function fitting(over: boolean): MusicPiece | null {
    for (const cue of situation.cues) {
      const of = situation.pieces.filter((piece) => piece.cue === cue && !(now() - (broken.get(piece.id) ?? -Infinity) < BROKEN_MS));
      if (!of.length) continue;
      const current = playing?.piece;
      if (!over && current?.cue === cue && of.some((piece) => piece.id === current.id)) return current;
      if (cue === 'song' && now() < restUntil) continue;
      return nextOf(cue, of, heard, random);
    }
    return null;
  }

  function show(deck: Deck): void {
    deck.audio.volume = Math.max(0, Math.min(1, deck.level * situation.loudness * duck));
  }

  function step(): void {
    const ms = Math.max(0, now() - stepped);
    stepped = now();
    const under = situation.voice ? UNDER_A_VOICE : 1;
    duck = towards(duck, under, ms, DUCK_MS);
    for (const deck of decks) {
      deck.level = towards(deck.level, deck.target, ms, deck.fadeMs);
      show(deck);
      if (deck.level === 0 && deck.target === 0) {
        deck.audio.pause();
        if (deck !== playing) deck.piece = null;
      }
    }
    if (duck === under && decks.every((deck) => deck.level === deck.target)) {
      stopSteps?.();
      stopSteps = null;
    }
  }

  function move(): void {
    if (stopSteps) return;
    stepped = now();
    stopSteps = every(step, STEP_MS);
  }

  function start(deck: Deck): void {
    const { piece } = deck;
    deck.audio.play().then(() => { deck.blocked = false; }, (error: unknown) => {
      if (deck.piece !== piece || closed) return;
      const name = error instanceof Error || error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError') deck.blocked = true;
      else if (name !== 'AbortError') fail(deck);
    });
  }

  function fail(deck: Deck): void {
    if (!deck.piece || closed) return;
    broken.set(deck.piece.id, now());
    deck.piece = null;
    deck.level = deck.target = 0;
    if (deck === playing) {
      playing = null;
      choose(false);
    }
  }

  function ended(deck: Deck): void {
    if (closed || deck !== playing || !deck.piece) return;
    if (deck.piece.cue === 'song') rest();
    choose(true);
  }

  function rest(): void {
    restUntil = now() + REST_MS;
    stopRest?.();
    stopRest = after(() => { stopRest = null; choose(false); }, REST_MS);
  }

  function choose(over: boolean): void {
    if (closed) return;
    const quiet = situation.away || situation.loudness === 0;
    if (quiet && !playing) return;
    const piece = fitting(over);
    if (piece && piece === playing?.piece && !over) {
      const wakes = !quiet && playing.target === 0;
      playing.target = quiet ? 0 : 1;
      if (wakes) start(playing);
      move();
      return;
    }
    // The same piece again, where a cue has only the one.
    if (over && piece && playing?.piece?.id === piece.id && !quiet) {
      heard.set(piece.id, (begun += 1));
      playing.audio.currentTime = 0;
      start(playing);
      return;
    }
    const before = playing;
    if (before) {
      before.fadeMs = isFight(before.piece?.cue) || isFight(piece?.cue) || isFight(situation.cues[0]) ? FIGHT_FADE_MS : FADE_MS;
      before.target = 0;
      playing = null;
    }
    // Beside what fades out: that may also be a piece whose cue went a moment ago.
    const louder = before ?? (decks[0].level > decks[1].level ? decks[0] : decks[1]);
    if (piece && !quiet) begin(decks[louder === decks[0] ? 1 : 0], piece, before?.fadeMs ?? FADE_MS);
    move();
  }

  function begin(deck: Deck, piece: MusicPiece, fadeMs: number): void {
    deck.audio.pause();
    Object.assign(deck, { piece, level: 0, target: 1, fadeMs, blocked: false });
    deck.audio.src = piece.url;
    playing = deck;
    heard.set(piece.id, (begun += 1));
    show(deck);
    start(deck);
  }

  return {
    update: (nextSituation) => {
      situation = nextSituation;
      choose(false);
      if (playing) show(playing);
      move();
    },
    touched: () => {
      if (playing?.blocked && playing.target > 0) {
        playing.level = 0;
        start(playing);
        move();
      }
    },
    close: () => {
      closed = true;
      stopSteps?.();
      stopRest?.();
      for (const deck of decks) {
        deck.audio.onended = deck.audio.onerror = null;
        deck.audio.pause();
      }
      playing = null;
    },
  };
}
