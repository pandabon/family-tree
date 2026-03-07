import { render, setNodeClassHook, setValueLabelHook, truncate } from './renderer';
import type { DiffHierarchyDatum } from '../src/types';
import type { JsonHierarchyDatum } from '../src/types';
import type { HierarchyNode, HierarchyPointNode } from 'd3-hierarchy';

// Augmented node type used by renderer internals
interface ExtNode extends HierarchyNode<JsonHierarchyDatum> {
  _children?: this['children'];
}

/** Appends a Sync button to the existing #toolbar. Call once at init. */
export function addSyncButton(onClick: () => void): void {
  const toolbar = document.getElementById('toolbar');
  if (!toolbar) return;

  const sep = document.createElement('div');
  sep.className = 'sep';

  const btn = document.createElement('button');
  btn.innerHTML = '<span class="btn-icon">↺</span><span class="btn-label">Sync</span>';
  btn.title = 'Re-read files and refresh diff';
  btn.setAttribute('aria-label', 'Sync diff');
  btn.addEventListener('click', onClick);

  toolbar.append(sep, btn);
}

export function renderDiff(data: DiffHierarchyDatum): void {
  // Inject diff legend if not already present
  if (!document.getElementById('diff-legend')) {
    injectLegend();
  }

  // Hook: append diff-status CSS class to each node
  setNodeClassHook((d: ExtNode) => {
    const datum = d.data as DiffHierarchyDatum;
    return datum.diffStatus ? [`diff-${datum.diffStatus}`] : [];
  });

  // Hook: show "old → new" for modified primitives
  setValueLabelHook((d: HierarchyPointNode<JsonHierarchyDatum>) => {
    const datum = d.data as DiffHierarchyDatum;
    if (datum.diffStatus === 'modified' && datum.oldValue !== undefined) {
      return truncate(`${datum.oldValue} → ${datum.value ?? ''}`, 34);
    }
    return truncate(datum.value ?? '', 26);
  });

  // Cast is safe: DiffHierarchyDatum extends JsonHierarchyDatum
  render(data as JsonHierarchyDatum);
}

function injectLegend(): void {
  const legend = document.createElement('div');
  legend.id = 'diff-legend';

  const items: Array<{ cls: string; label: string }> = [
    { cls: 'added',     label: 'Added'     },
    { cls: 'removed',   label: 'Removed'   },
    { cls: 'modified',  label: 'Modified'  },
    { cls: 'unchanged', label: 'Unchanged' },
  ];

  for (const { cls, label } of items) {
    const item = document.createElement('div');
    item.className = 'legend-item';

    const swatch = document.createElement('span');
    swatch.className = `legend-swatch ${cls}`;

    const text = document.createElement('span');
    text.textContent = label;

    item.append(swatch, text);
    legend.appendChild(item);
  }

  document.body.appendChild(legend);
}
