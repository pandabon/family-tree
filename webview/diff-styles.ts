export function getDiffStyles(): string {
  return `
    /* ── Diff node colors ────────────────────────────────────────────────────── */

    /* Added: green */
    .node.diff-added rect {
      fill: rgba(35, 134, 54, 0.18);
      stroke: #2ea043;
      stroke-width: 1.5px;
    }
    .node.diff-added .label-key { fill: #3fb950; }

    /* Removed: red */
    .node.diff-removed rect {
      fill: rgba(248, 81, 73, 0.15);
      stroke: #f85149;
      stroke-width: 1.5px;
    }
    .node.diff-removed .label-key { fill: #f85149; }

    /* Modified: amber */
    .node.diff-modified rect {
      fill: rgba(187, 128, 9, 0.15);
      stroke: #d29922;
      stroke-width: 1.5px;
    }
    .node.diff-modified .label-key  { fill: #e3b341; }
    .node.diff-modified .label-value,
    .node.diff-modified .label-count { fill: #d29922; font-style: normal; }

    /* ── Diff legend ─────────────────────────────────────────────────────────── */
    #diff-legend {
      position: absolute;
      bottom: 12px;
      left: 12px;
      display: flex;
      gap: 12px;
      z-index: 10;
      background: var(--vscode-editorWidget-background, var(--vscode-input-background));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border));
      border-radius: 5px;
      padding: 5px 10px;
      font-size: 11px;
      opacity: 0.9;
    }
    #diff-legend .legend-item {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    #diff-legend .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 2px;
      border: 1.5px solid;
      flex-shrink: 0;
    }
    .legend-swatch.added    { background: rgba(35, 134, 54, 0.25); border-color: #2ea043; }
    .legend-swatch.removed  { background: rgba(248, 81, 73, 0.20); border-color: #f85149; }
    .legend-swatch.modified { background: rgba(187, 128, 9, 0.20);  border-color: #d29922; }
    .legend-swatch.unchanged {
      background: var(--vscode-editorWidget-background, var(--vscode-input-background));
      border-color: var(--vscode-widget-border, var(--vscode-panel-border));
    }
  `;
}
