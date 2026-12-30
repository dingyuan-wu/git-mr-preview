import type { ExtensionToWebviewMessage, WebviewToExtensionMessage } from '../../../src/types';

interface VsCodeApi {
  postMessage(message: WebviewToExtensionMessage): void;
  getState<T>(): T | undefined;
  setState<T>(state: T): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let cachedApi: VsCodeApi | null = null;

export function getVsCodeApi(): VsCodeApi {
  if (cachedApi) {
    return cachedApi;
  }
  if (typeof acquireVsCodeApi === 'function') {
    cachedApi = acquireVsCodeApi();
    return cachedApi;
  }
  // Fallback for standalone browser dev preview
  cachedApi = {
    postMessage: (msg) => console.debug('[mock vscode.postMessage]', msg),
    getState: () => undefined,
    setState: () => {},
  };
  return cachedApi;
}

export function onExtensionMessage(handler: (msg: ExtensionToWebviewMessage) => void): () => void {
  const listener = (event: MessageEvent<ExtensionToWebviewMessage>) => {
    if (event.data && typeof event.data === 'object' && 'type' in event.data) {
      handler(event.data);
    }
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
