import { initRenderer, render, setSyncCallback, JsonHierarchyDatum } from './renderer';
import { getStyles } from './styles';

declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
};

const vscode = acquireVsCodeApi();

// Inject styles before anything renders
const styleEl = document.createElement('style');
styleEl.textContent = getStyles();
document.head.appendChild(styleEl);

// Boot the renderer as soon as the DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  initRenderer();
  setSyncCallback(() => vscode.postMessage({ type: 'sync' }));
  // Signal to the extension host that we're ready to receive data
  vscode.postMessage({ type: 'ready' });
});

// Receive messages from the extension host
window.addEventListener('message', (event: MessageEvent<{ type: string; data: JsonHierarchyDatum }>) => {
  const msg = event.data;
  if (msg.type === 'render') {
    render(msg.data);
  }
});
