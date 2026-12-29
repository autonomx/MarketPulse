/**
 * What one tab of the play screen tells the others in this browser: that something came first, so their chatter stops
 * at once (docs/rpg/design/npc-chatter.md, 7 and 8). Another browser learns it from the server, a line later.
 */
export interface RpgTabMessage {
  /** A turn of a campaign, or a voice the player listens to. */
  first: 'turn' | 'voice';
  sessionId: string;
}

const CHANNEL = 'omnix:rpg:first';
const heard = new Set<(message: RpgTabMessage) => void>();
let channel: BroadcastChannel | null = null;

function open(): BroadcastChannel | null {
  // Under jsdom the only one is Node's, which would reach unrelated test workers.
  if (channel || typeof BroadcastChannel === 'undefined' || navigator.userAgent.includes('jsdom')) return channel;
  channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<RpgTabMessage>) => receiveFromRpgTab(data);
  return channel;
}

export function tellRpgTabs(message: RpgTabMessage): void {
  open()?.postMessage(message);
}

export function receiveFromRpgTab(message: RpgTabMessage): void {
  for (const listener of heard) listener(message);
}

export function onRpgTab(listener: (message: RpgTabMessage) => void): () => void {
  open();
  heard.add(listener);
  return () => {
    heard.delete(listener);
  };
}
