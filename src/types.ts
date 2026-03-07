// ── Shared types (extension host + webview) ───────────────────────────────────

export interface JsonHierarchyDatum {
  name: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  value?: string; // display value for leaf / container count
  children?: JsonHierarchyDatum[];
}

export type DiffStatus = 'added' | 'removed' | 'modified' | 'unchanged';

export interface DiffHierarchyDatum extends JsonHierarchyDatum {
  diffStatus: DiffStatus;
  /** Populated for 'modified' primitive nodes: the before-value display string */
  oldValue?: string;
  children?: DiffHierarchyDatum[];
}
