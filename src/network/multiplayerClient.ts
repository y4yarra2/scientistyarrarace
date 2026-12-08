import {
  NetworkRacerSnapshot,
  PublicRoomSummary,
  RoomStateSnapshot,
} from '../types/game';

export type ServerMessage =
  | { type: 'rooms:updated'; rooms: PublicRoomSummary[] }
  | { type: 'room:state'; room: RoomStateSnapshot }
  | { type: 'race:countdown'; step: '3' | '2' | '1' | 'GO!' }
  | { type: 'race:state'; elapsedMs: number; racers: NetworkRacerSnapshot[] }
  | { type: 'race:finished'; elapsedMs: number; standings: NetworkRacerSnapshot[] }
  | {
      type: 'race:playerEvent';
      clientId: string;
      playerName: string;
      event: 'superNitro' | 'stopped' | 'finished';
    }
  | { type: 'error'; message: string };

type MessageListener = (msg: ServerMessage) => void;
type StatusListener = (connected: boolean) => void;

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'server';
  const key = 'syr_client_id';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `racer-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

class MultiplayerClient {
  public readonly clientId = getOrCreateClientId();
  private ws: WebSocket | null = null;
  private listeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();
  private pendingQueue: string[] = [];
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private activeRoomCode: string | null = null;
  private intentionallyClosed = false;

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect() {
    if (typeof window === 'undefined') return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.intentionallyClosed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.notifyStatus(true);

      // Flush pending messages
      while (this.pendingQueue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const raw = this.pendingQueue.shift()!;
        socket.send(raw);
      }

      // Refresh open rooms list
      this.send({ type: 'rooms:list' });

      // Re-sync room if we had an active room before disconnect
      if (this.activeRoomCode) {
        this.send({
          type: 'room:join',
          roomCode: this.activeRoomCode,
        });
      }
    };

    socket.onmessage = (evt) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(evt.data)) as ServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:state') {
        this.activeRoomCode = msg.room.code;
      }

      this.listeners.forEach((fn) => fn(msg));
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      this.notifyStatus(false);
      if (!this.intentionallyClosed) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // onclose handles cleanup & retry
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(5000, 600 * Math.pow(1.5, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  public disconnect() {
    this.intentionallyClosed = true;
    this.activeRoomCode = null;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.notifyStatus(false);
  }

  public setActiveRoomCode(code: string | null) {
    this.activeRoomCode = code;
  }

  public send(payload: Record<string, unknown>) {
    const body = JSON.stringify({
      ...payload,
      clientId: this.clientId,
    });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(body);
    } else {
      if (this.pendingQueue.length > 20) {
        this.pendingQueue.shift();
      }
      this.pendingQueue.push(body);
      this.connect();
    }
  }

  public subscribe(listener: MessageListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.isConnected());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatus(connected: boolean) {
    this.statusListeners.forEach((fn) => fn(connected));
  }
}

export const multiplayerClient = new MultiplayerClient();
