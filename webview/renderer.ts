import { hierarchy, tree, HierarchyNode, HierarchyPointNode, HierarchyPointLink } from 'd3-hierarchy';
import { zoom, zoomIdentity, ZoomBehavior, ZoomTransform } from 'd3-zoom';
import { select, Selection } from 'd3-selection';
import { linkVertical, linkHorizontal } from 'd3-shape';
import type { JsonHierarchyDatum } from '../src/types';

export type { JsonHierarchyDatum } from '../src/types';

type Direction   = 'vertical'     | 'horizontal';
type ColorScheme = 'auto'         | 'light'  | 'dark';
type ExportFormat = 'png'         | 'jpg'    | 'svg';
type ExportBg    = 'white'        | 'dark'   | 'transparent';

// Augment HierarchyNode to store hidden children during collapse
interface ExtNode extends HierarchyNode<JsonHierarchyDatum> {
  _children?: this['children'];
  x0?: number;
  y0?: number;
}

// ── Layout constants ─────────────────────────────────────────────────────────

const NODE_W_MAX = 180; // max visual rect width
const NODE_W_MIN = 40;  // min visual rect width
const NODE_H = 40;
const NODE_PAD_X = 14;  // horizontal text padding inside the rect
const GAP_BETWEEN = 12; // minimum pixel gap between node edges (siblings)
const GAP_COUSIN  = 20; // minimum pixel gap between node edges (non-siblings)
const SLOT_H = 80;      // center-to-center vertical distance between levels
const TRANSITION_MS = 220;
const LARGE_TREE_THRESHOLD = 500; // skip transition above this many visible nodes

// ── Sync callback (set by main.ts) ───────────────────────────────────────────

let _syncCallback: (() => void) | null = null;

export function setSyncCallback(fn: () => void): void {
  _syncCallback = fn;
}

// ── Module state ─────────────────────────────────────────────────────────────

let svgEl!: SVGSVGElement;
let svgSel!: Selection<SVGSVGElement, unknown, null, undefined>;
let containerSel!: Selection<SVGGElement, unknown, null, undefined>;
let zoomBehavior!: ZoomBehavior<SVGSVGElement, unknown>;
let currentTransform: ZoomTransform = zoomIdentity;

let rootNode: ExtNode | null = null;
let direction: Direction = 'vertical';
let colorScheme: ColorScheme = 'auto';
let isFirstRender = true;

// ── Extension hooks (used by diff-renderer) ───────────────────────────────────

let _nodeClassHook: ((d: ExtNode) => string[]) | null = null;
let _valueLabelHook: ((d: HierarchyPointNode<JsonHierarchyDatum>) => string) | null = null;

export function setNodeClassHook(fn: ((d: ExtNode) => string[]) | null): void {
  _nodeClassHook = fn;
}
export function setValueLabelHook(fn: ((d: HierarchyPointNode<JsonHierarchyDatum>) => string) | null): void {
  _valueLabelHook = fn;
}

// ── Canvas text measurement (no DOM insertion needed) ─────────────────────────

let _measureCtx: CanvasRenderingContext2D | null = null;

function measureNodeWidth(name: string, value: string | undefined): number {
  if (!_measureCtx) {
    _measureCtx = document.createElement('canvas').getContext('2d')!;
  }
  const family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  _measureCtx.font = `600 12px ${family}`;
  const keyW = _measureCtx.measureText(truncate(name, 24)).width;
  _measureCtx.font = `italic 11px ${family}`;
  const valW = value ? _measureCtx.measureText(truncate(value, 26)).width : 0;
  return Math.max(NODE_W_MIN, Math.min(NODE_W_MAX, Math.max(keyW, valW) + NODE_PAD_X * 2));
}

// ── Init ─────────────────────────────────────────────────────────────────────

export function initRenderer(): void {
  // Inject styles
  const styleEl = document.createElement('style');
  styleEl.id = 'json-tree-styles';
  document.head.appendChild(styleEl);
  // styles injected by main.ts via getStyles()

  // Build toolbar
  buildToolbar();

  // Create SVG
  svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgEl.id = 'tree-svg';
  document.body.appendChild(svgEl);

  svgSel = select<SVGSVGElement, unknown>(svgEl);

  // Container group (all tree content lives here, transformed by zoom)
  containerSel = svgSel.append<SVGGElement>('g').attr('class', 'container');

  // Zoom behaviour
  zoomBehavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.04, 4])
    .on('zoom', (event: { transform: ZoomTransform }) => {
      currentTransform = event.transform;
      containerSel.attr('transform', String(event.transform));
    });

  svgSel.call(zoomBehavior);

  // Prevent context menu on right-click
  svgEl.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ── Toolbar ───────────────────────────────────────────────────────────────────

function buildToolbar(): void {
  const bar = document.createElement('div');
  bar.id = 'toolbar';

  // ── Direction ──────────────────────────────────────────────────────────────
  const btnVertical   = makeButton('↕', 'Vertical',   'Vertical layout',   () => setDirection('vertical'));
  const btnHorizontal = makeButton('↔', 'Horizontal', 'Horizontal layout', () => setDirection('horizontal'));
  btnVertical.classList.add('active');

  const sep1 = document.createElement('div'); sep1.className = 'sep';

  // ── Collapse / Expand ──────────────────────────────────────────────────────
  const btnCollapseAll = makeButton('⊟', 'Collapse All', 'Collapse all nodes', () => {
    if (!rootNode) return;
    walkAll(rootNode, (ext) => {
      if (ext.depth > 0 && ext.children) {
        ext._children = ext.children;
        ext.children = undefined;
      }
    });
    update(rootNode);
  });

  const btnExpandAll = makeButton('⊞', 'Expand All', 'Expand all nodes', () => {
    if (!rootNode) return;
    walkAll(rootNode, (ext) => {
      if (ext._children) {
        ext.children = ext._children;
        ext._children = undefined;
      }
    });
    update(rootNode);
  });

  const sep2 = document.createElement('div'); sep2.className = 'sep';

  // ── Zoom ───────────────────────────────────────────────────────────────────
  const btnZoomIn  = makeButton('+',  'Zoom In',  'Zoom in',   () => svgSel.transition().duration(200).call(zoomBehavior.scaleBy, 1.35));
  const btnZoomOut = makeButton('−',  'Zoom Out', 'Zoom out',  () => svgSel.transition().duration(200).call(zoomBehavior.scaleBy, 0.74));
  const btnReset   = makeButton('⌖', 'Reset',    'Reset zoom', () => svgSel.transition().duration(300).call(zoomBehavior.transform, zoomIdentity));

  const sep3 = document.createElement('div'); sep3.className = 'sep';

  // ── Theme toggle ───────────────────────────────────────────────────────────
  const SCHEME_ORDER: ColorScheme[] = ['auto', 'light', 'dark'];
  const SCHEME_ICON:  Record<ColorScheme, string> = { auto: '◐', light: '☀', dark: '🌙' };
  const SCHEME_LABEL: Record<ColorScheme, string> = { auto: 'Theme', light: 'Light', dark: 'Dark' };

  const btnTheme = makeButton('◐', 'Theme', 'Cycle color theme (auto → light → dark)', () => {
    const next = SCHEME_ORDER[(SCHEME_ORDER.indexOf(colorScheme) + 1) % SCHEME_ORDER.length];
    colorScheme = next;
    if (colorScheme === 'auto') { delete document.body.dataset.scheme; }
    else { document.body.dataset.scheme = colorScheme; }
    btnTheme.classList.toggle('active', colorScheme !== 'auto');
    btnTheme.innerHTML =
      `<span class="btn-icon">${SCHEME_ICON[colorScheme]}</span>` +
      `<span class="btn-label">${SCHEME_LABEL[colorScheme]}</span>`;
  });

  const sep4 = document.createElement('div'); sep4.className = 'sep';

  // ── Sync ───────────────────────────────────────────────────────────────────
  const btnSync = makeButton('↺', 'Sync', 'Re-sync from file', () => {
    _syncCallback?.();
  });

  const sep5 = document.createElement('div'); sep5.className = 'sep';

  // ── Export ─────────────────────────────────────────────────────────────────
  const exportWrap = document.createElement('div');
  exportWrap.id = 'export-wrap';

  const exportMenu = document.createElement('div');
  exportMenu.id = 'export-menu';
  exportMenu.style.display = 'none';

  let exportOpen = false;
  const btnExport = makeButton('⬇', 'Export', 'Export tree as image or SVG', () => {
    exportOpen = !exportOpen;
    exportMenu.style.display = exportOpen ? 'flex' : 'none';
    btnExport.classList.toggle('active', exportOpen);
  });

  // Close when clicking outside the export widget
  document.addEventListener('click', (e) => {
    if (exportOpen && !exportWrap.contains(e.target as Node)) {
      exportOpen = false;
      exportMenu.style.display = 'none';
      btnExport.classList.remove('active');
    }
  }, true);

  function addMenuHeader(text: string): void {
    const el = document.createElement('div');
    el.className = 'menu-header';
    el.textContent = text;
    exportMenu.appendChild(el);
  }
  function addMenuSep(): void {
    const el = document.createElement('div');
    el.className = 'menu-sep';
    exportMenu.appendChild(el);
  }
  function addMenuItem(label: string, fmt: ExportFormat, bg: ExportBg): void {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.addEventListener('click', () => {
      exportOpen = false;
      exportMenu.style.display = 'none';
      btnExport.classList.remove('active');
      doExport(fmt, bg).catch(console.error);
    });
    exportMenu.appendChild(btn);
  }

  addMenuHeader('PNG');
  addMenuItem('  White background',  'png', 'white');
  addMenuItem('  Dark background',   'png', 'dark');
  addMenuItem('  Transparent',       'png', 'transparent');
  addMenuSep();
  addMenuHeader('JPG');
  addMenuItem('  White background',  'jpg', 'white');
  addMenuItem('  Dark background',   'jpg', 'dark');
  addMenuSep();
  addMenuHeader('SVG');
  addMenuItem('  White background',  'svg', 'white');
  addMenuItem('  Dark background',   'svg', 'dark');
  addMenuItem('  Transparent',       'svg', 'transparent');

  exportWrap.append(btnExport, exportMenu);

  // Keep direction buttons in sync
  (window as unknown as Record<string, unknown>).__jtSetActiveDir = (
    d: Direction,
  ) => {
    btnVertical.classList.toggle('active', d === 'vertical');
    btnHorizontal.classList.toggle('active', d === 'horizontal');
  };

  bar.append(
    btnVertical, btnHorizontal, sep1,
    btnCollapseAll, btnExpandAll, sep2,
    btnZoomIn, btnZoomOut, btnReset, sep3,
    btnTheme, sep4,
    btnSync, sep5,
    exportWrap,
  );
  document.body.appendChild(bar);
}

function makeButton(icon: string, label: string, tooltip: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.innerHTML = `<span class="btn-icon">${icon}</span><span class="btn-label">${label}</span>`;
  btn.title = tooltip;
  btn.setAttribute('aria-label', tooltip);
  btn.addEventListener('click', onClick);
  return btn;
}

/** Walk every node in the tree, including collapsed subtrees via _children */
function walkAll(node: ExtNode, fn: (n: ExtNode) => void): void {
  fn(node);
  const children = (node.children ?? node._children ?? []) as ExtNode[];
  for (const child of children) walkAll(child, fn);
}

function setDirection(d: Direction): void {
  direction = d;
  (
    (window as unknown as Record<string, unknown>).__jtSetActiveDir as (
      d: Direction,
    ) => void
  )(d);
  if (rootNode) update(rootNode);
}

// ── Public render entry point ─────────────────────────────────────────────────

export function render(data: JsonHierarchyDatum): void {
  isFirstRender = true;
  rootNode = hierarchy(data, (d) => d.children) as ExtNode;

  // Collapse all children initially — only root is expanded
  rootNode.descendants().forEach((d) => {
    const ext = d as ExtNode;
    if (d.depth > 0 && ext.children) {
      ext._children = ext.children;
      ext.children = undefined;
    }
  });

  // Seed start positions for enter animation
  (rootNode as ExtNode).x0 = 0;
  (rootNode as ExtNode).y0 = 0;

  update(rootNode);
}

// ── Core update ───────────────────────────────────────────────────────────────

function update(source: ExtNode): void {
  if (!rootNode) return;

  // Count currently visible nodes to decide on transitions
  const visibleCount = rootNode.descendants().length;
  const dur = visibleCount > LARGE_TREE_THRESHOLD ? 0 : TRANSITION_MS;

  // ── Layout ─────────────────────────────────────────────────────────────────
  // Pre-measure compact key widths for every visible node using canvas
  const widthMap = new WeakMap<object, number>();
  for (const node of rootNode.descendants()) {
    widthMap.set(node, measureNodeWidth(node.data.name, node.data.value));
  }

  // nodeSize unit = 1px; separation() returns actual pixel distance between centres
  const treeLayout = tree<JsonHierarchyDatum>()
    .nodeSize([1, SLOT_H]) // x-unit = 1px so separation() returns raw pixels; SLOT_H = depth gap
    .separation((a, b) => {
      const wa = widthMap.get(a) ?? NODE_W_MIN;
      const wb = widthMap.get(b) ?? NODE_W_MIN;
      const gap = a.parent === b.parent ? GAP_BETWEEN : GAP_COUSIN;
      return (wa + wb) / 2 + gap;
    });
  treeLayout(rootNode as HierarchyNode<JsonHierarchyDatum>);

  const nodes = rootNode.descendants() as HierarchyPointNode<JsonHierarchyDatum>[];
  const links = rootNode.links() as HierarchyPointLink<JsonHierarchyDatum>[];

  // For horizontal: x→screen-y, y→screen-x
  const px = (d: HierarchyPointNode<JsonHierarchyDatum>) =>
    direction === 'vertical' ? d.x : d.y;
  const py = (d: HierarchyPointNode<JsonHierarchyDatum>) =>
    direction === 'vertical' ? d.y : d.x;

  // ── Links ──────────────────────────────────────────────────────────────────
  const linkPathFn =
    direction === 'vertical'
      ? linkVertical<HierarchyPointLink<JsonHierarchyDatum>,
          HierarchyPointNode<JsonHierarchyDatum>>()
          .x((d) => d.x)
          .y((d) => d.y)
      : linkHorizontal<HierarchyPointLink<JsonHierarchyDatum>,
          HierarchyPointNode<JsonHierarchyDatum>>()
          .x((d) => d.y)
          .y((d) => d.x);

  const linkUpdate = containerSel
    .selectAll<SVGPathElement, HierarchyPointLink<JsonHierarchyDatum>>('path.link')
    .data(links, (d) => (d.target as unknown as ExtNode).data.name + '-' + (d.target as unknown as ExtNode).depth);

  linkUpdate
    .enter()
    .insert('path', 'g') // insert behind nodes
    .attr('class', 'link')
    .attr('d', () => {
      // start from source's old position
      const o = { x: (source as unknown as HierarchyPointNode<JsonHierarchyDatum>).x ?? 0, y: (source as unknown as HierarchyPointNode<JsonHierarchyDatum>).y ?? 0 };
      return linkPathFn({ source: o as HierarchyPointNode<JsonHierarchyDatum>, target: o as HierarchyPointNode<JsonHierarchyDatum> });
    })
    .merge(linkUpdate as unknown as Selection<SVGPathElement, HierarchyPointLink<JsonHierarchyDatum>, SVGGElement, unknown>)
    .transition()
    .duration(dur)
    .attr('d', linkPathFn);

  linkUpdate
    .exit()
    .transition()
    .duration(dur)
    .attr('opacity', 0)
    .remove();

  // ── Nodes ──────────────────────────────────────────────────────────────────
  const nodeUpdate = containerSel
    .selectAll<SVGGElement, HierarchyPointNode<JsonHierarchyDatum>>('g.node')
    .data(nodes, (d) => (d as unknown as ExtNode).data.name + '-' + d.depth);

  // Enter
  const nodeEnter = nodeUpdate
    .enter()
    .append('g')
    .attr('class', (d) => nodeClass(d as unknown as ExtNode))
    .attr('transform', () => {
      const sx = px(source as unknown as HierarchyPointNode<JsonHierarchyDatum>);
      const sy = py(source as unknown as HierarchyPointNode<JsonHierarchyDatum>);
      return `translate(${sx},${sy})`;
    })
    .attr('opacity', 0)
    .on('click', (_event, d) => toggleNode(d as unknown as ExtNode));

  // Rect background — width set after measurement below
  nodeEnter
    .append('rect')
    .attr('y', -NODE_H / 2)
    .attr('height', NODE_H);

  // Key label (top line)
  nodeEnter
    .append('text')
    .attr('class', 'label-key')
    .attr('y', -7)
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'middle')
    .text((d) => truncate(d.data.name, 24));

  // Value / count label (bottom line) — always visible
  nodeEnter
    .append('text')
    .attr('class', (d) =>
      d.data.type === 'object' || d.data.type === 'array'
        ? 'label-count'
        : 'label-value',
    )
    .attr('y', 9)
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'middle')
    .text((d) => _valueLabelHook ? _valueLabelHook(d) : truncate(d.data.value ?? '', 26));

  // Shrink-wrap rect to widest label
  nodeEnter.each(function () {
    const g = this as SVGGElement;
    const texts = g.querySelectorAll<SVGTextElement>('text');
    const maxW = Array.from(texts).reduce((m, t) => Math.max(m, t.getComputedTextLength()), 0);
    const w = Math.max(NODE_W_MIN, Math.min(NODE_W_MAX, maxW + NODE_PAD_X * 2));
    select(g).select('rect').attr('x', -w / 2).attr('width', w);
  });

  // Update (enter + existing)
  const merged = nodeEnter.merge(
    nodeUpdate as unknown as typeof nodeEnter,
  );

  merged
    .transition()
    .duration(dur)
    .attr('class', (d) => nodeClass(d as unknown as ExtNode))
    .attr('transform', (d) => `translate(${px(d)},${py(d)})`)
    .attr('opacity', 1);

  // Update text on existing nodes
  merged.select<SVGTextElement>('.label-key')
    .attr('y', -7)
    .text((d) => truncate(d.data.name, 24));
  merged.select<SVGTextElement>('.label-value, .label-count')
    .attr('y', 9)
    .attr('opacity', 1)
    .text((d) => _valueLabelHook ? _valueLabelHook(d) : truncate(d.data.value ?? '', 26));

  // Exit
  nodeUpdate
    .exit()
    .transition()
    .duration(dur)
    .attr('transform', () => {
      const sx = px(source as unknown as HierarchyPointNode<JsonHierarchyDatum>);
      const sy = py(source as unknown as HierarchyPointNode<JsonHierarchyDatum>);
      return `translate(${sx},${sy})`;
    })
    .attr('opacity', 0)
    .remove();

  // Stash positions for next animation origin
  nodes.forEach((d) => {
    const ext = d as unknown as ExtNode;
    ext.x0 = d.x;
    ext.y0 = d.y;
  });

  // Auto-fit on first render
  if (isFirstRender) {
    isFirstRender = false;
    setTimeout(() => fitView(), dur + 50);
  }
}

// ── Toggle collapse/expand ────────────────────────────────────────────────────

function toggleNode(d: ExtNode): void {
  if (d.children) {
    d._children = d.children;
    d.children = undefined;
  } else if (d._children) {
    d.children = d._children;
    d._children = undefined;
  }
  update(d);
}

// ── Fit to viewport ───────────────────────────────────────────────────────────

function fitView(): void {
  const bounds = (containerSel.node() as SVGGElement).getBBox();
  if (!bounds || bounds.width === 0) return;

  const W = svgEl.clientWidth || 800;
  const H = svgEl.clientHeight || 600;
  const pad = 40;

  const scale = Math.min(
    (W - pad * 2) / bounds.width,
    (H - pad * 2) / bounds.height,
    1.2, // don't over-zoom on small trees
  );
  const tx = W / 2 - scale * (bounds.x + bounds.width / 2);
  const ty = H / 2 - scale * (bounds.y + bounds.height / 2);

  svgSel
    .transition()
    .duration(350)
    .call(
      zoomBehavior.transform,
      zoomIdentity.translate(tx, ty).scale(scale),
    );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function nodeClass(d: ExtNode): string {
  const parts = ['node', `type-${d.data.type}`];
  if (d._children) parts.push('collapsed');
  if (_nodeClassHook) parts.push(..._nodeClassHook(d));
  return parts.join(' ');
}

export function truncate(s: string, maxLen: number): string {
  return s.length > maxLen ? s.slice(0, maxLen - 1) + '…' : s;
}

// ── Export ────────────────────────────────────────────────────────────────────

const EXPORT_STYLE_PROPS = [
  'fill', 'stroke', 'stroke-width', 'stroke-opacity', 'fill-opacity',
  'opacity', 'font-size', 'font-weight', 'font-family', 'font-style',
  'text-anchor', 'dominant-baseline', 'rx', 'ry',
] as const;

/** Recursively inline all computed CSS values as SVG presentation attributes */
function inlineComputedStyles(original: Element, clone: Element): void {
  const cs = getComputedStyle(original);
  for (const prop of EXPORT_STYLE_PROPS) {
    const val = cs.getPropertyValue(prop);
    if (val) clone.setAttribute(prop, val);
  }
  for (let i = 0; i < original.children.length; i++) {
    inlineComputedStyles(original.children[i], clone.children[i]);
  }
}

async function doExport(format: ExportFormat, bg: ExportBg): Promise<void> {
  const containerEl = containerSel.node() as SVGGElement;
  const bbox = containerEl.getBBox();
  if (!bbox || bbox.width === 0) return;

  const PAD = 24;
  const w = Math.ceil(bbox.width  + PAD * 2);
  const h = Math.ceil(bbox.height + PAD * 2);

  // Clone the tree group and inline all computed styles (resolves --vscode-* variables)
  const cloneG = containerEl.cloneNode(true) as SVGGElement;
  inlineComputedStyles(containerEl, cloneG);
  cloneG.setAttribute('transform', `translate(${PAD - bbox.x},${PAD - bbox.y})`);

  // Build a self-contained SVG
  const NS = 'http://www.w3.org/2000/svg';
  const exportSvgEl = document.createElementNS(NS, 'svg');
  exportSvgEl.setAttribute('xmlns', NS);
  exportSvgEl.setAttribute('width',   String(w));
  exportSvgEl.setAttribute('height',  String(h));
  exportSvgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

  if (bg !== 'transparent') {
    const bgRect = document.createElementNS(NS, 'rect');
    bgRect.setAttribute('width',  String(w));
    bgRect.setAttribute('height', String(h));
    bgRect.setAttribute('fill', bg === 'white' ? '#ffffff' : '#1e1e1e');
    exportSvgEl.appendChild(bgRect);
  }
  exportSvgEl.appendChild(cloneG);

  const svgStr = new XMLSerializer().serializeToString(exportSvgEl);

  if (format === 'svg') {
    downloadDataUrl(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`,
      'json-tree.svg',
    );
    return;
  }

  // Rasterize: SVG data URL → <img> → canvas → download
  const SCALE = 2; // HiDPI / retina
  const svgDataUrl =
    `data:image/svg+xml;charset=utf-8;base64,${btoa(unescape(encodeURIComponent(svgStr)))}`;

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width  = w * SCALE;
      canvas.height = h * SCALE;
      const ctx = canvas.getContext('2d')!;

      // Fill background for JPG (no transparency) or explicit bg colour
      if (format === 'jpg' || bg !== 'transparent') {
        ctx.fillStyle = bg === 'dark' ? '#1e1e1e' : '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      downloadDataUrl(canvas.toDataURL(mime, 0.95), `json-tree.${format}`);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = svgDataUrl;
  });
}

function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => document.body.removeChild(a), 100);
}
