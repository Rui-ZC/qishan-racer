interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}
interface DurableObjectId {
  toString(): string;
}
interface DurableObjectStub {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
interface DurableObjectStorage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
}
interface DurableObjectState {
  storage: DurableObjectStorage;
}
interface WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
interface WebSocket {
  accept(): void;
}
declare const WebSocketPair: {
  new (): WebSocketPair;
};
interface ResponseInit {
  webSocket?: WebSocket;
}
