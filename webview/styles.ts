export function getStyles(): string {
  return `
    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0; padding: 0;
      width: 100vw; height: 100vh;
      overflow: hidden;
      font-family: var(--vscode-font-family, system-ui, sans-serif);
      font-size: var(--vscode-font-size, 13px);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
    }

    #tree-svg {
      width: 100vw;
      height: 100vh;
      display: block;
      cursor: grab;
    }
    #tree-svg:active { cursor: grabbing; }

    /* ── Links ─────────────────────────────────────────────────────────── */
    .link {
      fill: none;
      stroke: var(--vscode-descriptionForeground);
      stroke-width: 1.5px;
      opacity: 0.45;
    }

    /* ── Nodes ─────────────────────────────────────────────────────────── */
    .node { cursor: pointer; }

    .node rect {
      rx: 5px; ry: 5px;
      fill: var(--vscode-editorWidget-background, var(--vscode-input-background));
      stroke: var(--vscode-widget-border, var(--vscode-panel-border));
      stroke-width: 1px;
    }
    .node:hover rect {
      stroke: var(--vscode-focusBorder);
      stroke-width: 1.5px;
    }
    .node.collapsed rect {
      fill: var(--vscode-list-activeSelectionBackground);
      stroke: var(--vscode-list-activeSelectionBackground);
    }

    .node .label-key {
      fill: var(--vscode-editorWidget-foreground, var(--vscode-editor-foreground));
      font-weight: 600;
      font-size: 12px;
    }
    .node .label-value {
      fill: var(--vscode-descriptionForeground);
      font-size: 11px;
      font-style: italic;
    }
    .node .label-count {
      fill: var(--vscode-descriptionForeground);
      font-size: 11px;
    }

    /* collapsed node: ensure text stays readable against selection bg */
    .node.collapsed .label-key,
    .node.collapsed .label-value,
    .node.collapsed .label-count {
      fill: var(--vscode-list-activeSelectionForeground);
    }

    /* type-coloured value text */
    .node.type-string   .label-value { fill: var(--vscode-symbolIcon-stringForeground,   #ce9178); }
    .node.type-number   .label-value { fill: var(--vscode-symbolIcon-numberForeground,   #b5cea8); }
    .node.type-boolean  .label-value { fill: var(--vscode-symbolIcon-booleanForeground,  #569cd6); }
    .node.type-null     .label-value { fill: var(--vscode-symbolIcon-nullForeground,     #808080); }

    /* ── Toolbar ───────────────────────────────────────────────────────── */
    #toolbar {
      position: absolute;
      top: 10px;
      right: 10px;
      display: flex;
      align-items: center;
      gap: 2px;
      z-index: 10;
      background: var(--vscode-editorWidget-background, var(--vscode-input-background));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border));
      border-radius: 5px;
      padding: 3px 4px;
    }
    #toolbar button {
      background: transparent;
      color: var(--vscode-editorWidget-foreground, var(--vscode-editor-foreground));
      border: none;
      height: 24px;
      font-size: 11px;
      line-height: 1;
      border-radius: 3px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 0 7px;
      opacity: 0.8;
      white-space: nowrap;
    }
    #toolbar button .btn-icon {
      font-size: 13px;
      line-height: 1;
    }
    #toolbar button .btn-label {
      font-size: 11px;
    }
    #toolbar button:hover {
      background: var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground));
      opacity: 1;
    }
    #toolbar button.active {
      background: var(--vscode-toolbar-activeBackground, var(--vscode-list-activeSelectionBackground));
      color: var(--vscode-list-activeSelectionForeground);
      opacity: 1;
    }
    #toolbar .sep {
      width: 1px;
      height: 16px;
      background: var(--vscode-widget-border, var(--vscode-panel-border));
      margin: 0 3px;
      opacity: 0.6;
    }

    /* ── Color scheme overrides ─────────────────────────────────────────────── */
    body[data-scheme="light"] {
      --vscode-editor-background:              #ffffff;
      --vscode-editor-foreground:              #1e1e1e;
      --vscode-editorWidget-background:        #f3f3f3;
      --vscode-editorWidget-foreground:        #1e1e1e;
      --vscode-descriptionForeground:          #616161;
      --vscode-widget-border:                  #c8c8c8;
      --vscode-panel-border:                   #c8c8c8;
      --vscode-focusBorder:                    #0078d4;
      --vscode-list-activeSelectionBackground: #0078d4;
      --vscode-list-activeSelectionForeground: #ffffff;
      --vscode-list-hoverBackground:           #e8e8e8;
      --vscode-toolbar-hoverBackground:        #e8e8e8;
      --vscode-toolbar-activeBackground:       #0078d4;
      --vscode-input-background:               #ffffff;
      --vscode-symbolIcon-stringForeground:    #a31515;
      --vscode-symbolIcon-numberForeground:    #098658;
      --vscode-symbolIcon-booleanForeground:   #0000ff;
      --vscode-symbolIcon-nullForeground:      #808080;
    }
    body[data-scheme="dark"] {
      --vscode-editor-background:              #1e1e1e;
      --vscode-editor-foreground:              #d4d4d4;
      --vscode-editorWidget-background:        #252526;
      --vscode-editorWidget-foreground:        #cccccc;
      --vscode-descriptionForeground:          #868686;
      --vscode-widget-border:                  #454545;
      --vscode-panel-border:                   #454545;
      --vscode-focusBorder:                    #007fd4;
      --vscode-list-activeSelectionBackground: #094771;
      --vscode-list-activeSelectionForeground: #ffffff;
      --vscode-list-hoverBackground:           #2a2d2e;
      --vscode-toolbar-hoverBackground:        #2a2d2e;
      --vscode-toolbar-activeBackground:       #094771;
      --vscode-input-background:               #3c3c3c;
      --vscode-symbolIcon-stringForeground:    #ce9178;
      --vscode-symbolIcon-numberForeground:    #b5cea8;
      --vscode-symbolIcon-booleanForeground:   #569cd6;
      --vscode-symbolIcon-nullForeground:      #808080;
    }

    /* ── Export dropdown ────────────────────────────────────────────────────── */
    #export-wrap { position: relative; }
    #export-menu {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      display: flex;
      flex-direction: column;
      background: var(--vscode-editorWidget-background, var(--vscode-input-background));
      border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border));
      border-radius: 5px;
      padding: 3px;
      z-index: 20;
      min-width: 172px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.3);
    }
    #export-menu button {
      background: transparent;
      color: var(--vscode-editorWidget-foreground, var(--vscode-editor-foreground));
      border: none;
      height: 24px;
      font-size: 11px;
      font-family: inherit;
      line-height: 1;
      border-radius: 3px;
      cursor: pointer;
      text-align: left;
      padding: 0 10px;
      white-space: nowrap;
      width: 100%;
    }
    #export-menu button:hover {
      background: var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground));
    }
    #export-menu .menu-sep {
      height: 1px;
      background: var(--vscode-widget-border, var(--vscode-panel-border));
      margin: 2px 4px;
      opacity: 0.6;
    }
    #export-menu .menu-header {
      font-size: 10px;
      color: var(--vscode-descriptionForeground);
      padding: 4px 10px 1px;
      pointer-events: none;
      opacity: 0.85;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
  `;
}
