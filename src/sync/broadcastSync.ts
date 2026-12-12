import type { SyncMessage } from '../types/models';

export const SYNC_CHANNEL_NAME = 'dullpresenter-sync';

type SyncListener = (msg: SyncMessage) => void;

class SyncBus {
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<SyncListener>();

  private ensureChannel(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    if (!this.channel) {
      this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<SyncMessage>) => {
        if (!event.data || typeof event.data !== 'object') return;
        for (const listener of this.listeners) {
          listener(event.data);
        }
      };
    }
    return this.channel;
  }

  post(message: SyncMessage): void {
    const ch = this.ensureChannel();
    if (!ch) return;
    try {
      ch.postMessage(message);
    } catch {
      // Channel might have been closed during HMR
      this.channel = null;
      this.ensureChannel()?.postMessage(message);
    }
  }

  subscribe(listener: SyncListener): () => void {
    this.ensureChannel();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const syncBus = new SyncBus();
