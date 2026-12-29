import { describe, expect, it } from 'vitest';
import { BROKEN_MS, createMusicPlayer, REST_MS, type MusicAudio, type MusicPiece, type MusicSituation } from './musicPlayer';

const piece = (cue: string, id = cue): MusicPiece => ({ id, cue, url: `/${id}` });
const ALL = ['town', 'inn', 'song', 'night', 'fight', 'title'].map((cue) => piece(cue));

class FakeAudio implements MusicAudio {
  src = '';
  volume = 0;
  currentTime = 0;
  playing = false;
  onended: MusicAudio['onended'] = null;
  onerror: MusicAudio['onerror'] = null;
  constructor(private readonly refuse: () => string) {}
  play() {
    const name = this.refuse();
    if (name) return Promise.reject(Object.assign(new Error(name), { name }));
    this.playing = true;
    return Promise.resolve();
  }
  pause() { this.playing = false; }
}

/** A page whose time passes when told. */
function page({ refuse = () => '' }: { refuse?: () => string } = {}) {
  let time = 0;
  const tasks: Array<{ at: number; every: number; run: () => void; off: boolean }> = [];
  const task = (every: boolean) => (run: () => void, ms: number) => {
    const made = { at: time + ms, every: every ? ms : 0, run, off: false };
    tasks.push(made);
    return () => { made.off = true; };
  };
  const audios: FakeAudio[] = [];
  const player = createMusicPlayer({
    audio: () => { const made = new FakeAudio(refuse); audios.push(made); return made; },
    now: () => time, random: () => 0, every: task(true), after: task(false),
  });
  let situation: MusicSituation = { pieces: ALL, cues: [], loudness: 1, voice: false, away: false };
  const pass = async (ms: number) => {
    const end = time + ms;
    for (;;) {
      await Promise.resolve();
      await Promise.resolve();
      const due = tasks.filter((item) => !item.off && item.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      time = due.at;
      if (due.every) due.at += due.every; else due.off = true;
      due.run();
    }
    time = end;
  };
  return {
    player, pass,
    set: (next: Partial<MusicSituation>) => { situation = { ...situation, ...next }; player.update(situation); },
    heard: () => Object.fromEntries(audios.filter((audio) => audio.playing && audio.volume > 0).map((audio) => [audio.src.slice(1), Number(audio.volume.toFixed(2))])),
    end: () => audios.filter((audio) => audio.playing).sort((a, b) => b.volume - a.volume)[0].onended?.call(window, new Event('ended')),
    audios,
  };
}

describe('the music player', () => {
  it('fades one place into the next, and goes on with the same piece across turns', async () => {
    const { set, pass, heard, audios } = page();
    set({ cues: ['town', 'wilds'] });
    await pass(3000);
    expect(heard()).toEqual({ town: 1 });
    audios[0].currentTime = 40;
    set({ cues: ['town'], pieces: [...ALL] });
    expect(audios[0].currentTime).toBe(40);
    set({ cues: ['night', 'town'] });
    await pass(1000);
    expect(heard()).toEqual({ town: 0.5, night: 0.5 });
    await pass(1500);
    expect(heard()).toEqual({ night: 1 });
  });

  it('is in the fight’s music in half a second, and silent in a fight without any', async () => {
    const { set, pass, heard } = page();
    set({ cues: ['town'] });
    await pass(3000);
    set({ cues: ['boss', 'fight'] });
    await pass(550);
    expect(heard()).toEqual({ fight: 1 });
    set({ pieces: [piece('town')], cues: ['fight'] });
    await pass(600);
    expect(heard()).toEqual({});
  });

  it('sings a song once, then rests with the inn’s music before the next', async () => {
    const { set, pass, heard, end } = page();
    set({ pieces: [piece('inn'), piece('song', 'mine'), piece('song', 'world')], cues: ['song', 'inn', 'town'] });
    await pass(3000);
    expect(heard()).toEqual({ mine: 1 });
    end();
    await pass(3000);
    expect(heard()).toEqual({ inn: 1 });
    end();  // the inn has one piece: it begins again
    await pass(REST_MS / 2);
    expect(heard()).toEqual({ inn: 1 });
    await pass(REST_MS);
    expect(heard()).toEqual({ world: 1 });
  });

  it('alternates between a cue’s pieces', async () => {
    const { set, pass, heard, end } = page();
    set({ pieces: [piece('town', 'a'), piece('town', 'b')], cues: ['town'] });
    await pass(3000);
    const order = [Object.keys(heard())[0]];
    for (let turn = 0; turn < 3; turn += 1) {
      end();
      await pass(3000);
      order.push(Object.keys(heard())[0]);
    }
    expect(order).toEqual(['a', 'b', 'a', 'b']);
  });

  it('is lowered under a voice, and gone while music is off or nobody looks', async () => {
    const { set, pass, heard, audios } = page();
    set({ cues: ['town'], loudness: 0.4 });
    await pass(3000);
    set({ voice: true });
    await pass(1000);
    expect(heard()).toEqual({ town: 0.1 });
    set({ voice: false, away: true });
    await pass(3000);
    expect(audios.some((audio) => audio.playing)).toBe(false);
    set({ away: false });
    await pass(3000);
    expect(heard()).toEqual({ town: 0.4 });
    set({ loudness: 0 });
    expect(heard()).toEqual({});
    await pass(3000);
    expect(audios.some((audio) => audio.playing)).toBe(false);
  });

  it('lets a piece fade under the next when no music was asked for in between', async () => {
    const { set, pass, heard } = page();
    set({ cues: ['title'] });
    await pass(3000);
    set({ cues: [] });
    await pass(500);
    set({ cues: ['town'] });
    await pass(500);
    expect(heard()).toEqual({ title: 0.5, town: 0.25 });
    await pass(2000);
    expect(heard()).toEqual({ town: 1 });
  });

  it('fades out when the moment has no music, and tries a piece again that couldn’t be played', async () => {
    const { set, pass, heard } = page();
    set({ cues: ['town'] });
    await pass(3000);
    set({ cues: [], pieces: [] });
    await pass(1000);
    expect(heard()).toEqual({ town: 0.5 });
    await pass(2000);
    expect(heard()).toEqual({});
    let reason = 'NotSupportedError';
    const server = page({ refuse: () => reason });
    server.set({ cues: ['town'] });
    await server.pass(3000);
    reason = '';
    server.set({ cues: ['town'], pieces: [...ALL] });
    await server.pass(3000);
    expect(server.heard()).toEqual({});
    await server.pass(BROKEN_MS);
    server.set({ cues: ['town'], pieces: [...ALL] });
    await server.pass(3000);
    expect(server.heard()).toEqual({ town: 1 });
  });

  it('waits for the first click, and leaves out a piece that can’t be played', async () => {
    let reason = 'NotAllowedError';
    const { player, set, pass, heard } = page({ refuse: () => reason });
    set({ cues: ['title'] });
    await pass(3000);
    expect(heard()).toEqual({});
    reason = '';
    player.touched();
    await pass(3000);
    expect(heard()).toEqual({ title: 1 });
    let first = true;
    const other = page({ refuse: () => { const was = first; first = false; return was ? 'NotSupportedError' : ''; } });
    other.set({ cues: ['night', 'town'] });
    await other.pass(3000);
    expect(other.heard()).toEqual({ town: 1 });
    player.close();
    expect(heard()).toEqual({});
  });
});
