import { create } from 'jsondiffpatch';
import { JsonHierarchyDatum, DiffHierarchyDatum, DiffStatus } from './types';
import { buildHierarchy } from './JsonTreePanel';

// ── Types ────────────────────────────────────────────────────────────────────

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// jsondiffpatch delta shapes
type DeltaAdded   = [JsonValue];
type DeltaDeleted = [JsonValue, 0, 0];
type DeltaModified = [JsonValue, JsonValue] | [JsonValue, JsonValue, 0] | [JsonValue, JsonValue, 2];
type ObjectDelta  = { [key: string]: unknown; _t?: undefined };
type ArrayDelta   = { _t: 'a'; [key: string]: unknown };
type Delta = DeltaAdded | DeltaDeleted | DeltaModified | ObjectDelta | ArrayDelta;

// ── Diff patcher ──────────────────────────────────────────────────────────────

const patcher = create({
  objectHash: (obj: object, index?: number) => {
    if (obj && !Array.isArray(obj)) {
      const o = obj as Record<string, unknown>;
      return String(o['id'] ?? o['_id'] ?? o['name'] ?? o['key'] ?? `$$index:${index ?? 0}`);
    }
    return `$$index:${index ?? 0}`;
  },
  arrays: { detectMove: false },
});

// ── Public API ────────────────────────────────────────────────────────────────

export function buildDiffHierarchy(
  left: JsonValue,
  right: JsonValue,
  rootName: string,
): DiffHierarchyDatum {
  const delta = patcher.diff(left, right) as Delta | undefined;
  return diffNode(left, right, delta, rootName, 0);
}

// ── Core recursive diff ───────────────────────────────────────────────────────

function diffNode(
  left: JsonValue,
  right: JsonValue,
  delta: Delta | undefined,
  name: string,
  depth: number,
): DiffHierarchyDatum {
  if (depth > 50) {
    return { name, type: 'string', value: '[max depth]', diffStatus: 'unchanged' };
  }

  // No change in this subtree
  if (delta === undefined) {
    return annotateAll(buildHierarchy(right, name, depth), 'unchanged');
  }

  // Array delta shapes: [v], [old,0,0], [old,new], [old,new,0], [old,new,2]
  if (Array.isArray(delta)) {
    if (delta.length === 1) {
      // Added
      return annotateAll(buildHierarchy(right, name, depth), 'added');
    }
    if (delta.length === 3 && delta[1] === 0 && delta[2] === 0) {
      // Removed
      return annotateAll(buildHierarchy(left, name, depth), 'removed');
    }
    // Modified primitive (length 2, or [old,new,0] move, or [old,new,2] text diff)
    const oldVal = delta[0] as JsonValue;
    const newVal = right ?? (delta[1] as JsonValue);
    return {
      name,
      type: getType(newVal),
      value: formatValue(newVal),
      oldValue: formatValue(oldVal),
      diffStatus: 'modified',
    };
  }

  // Object shape: check for _t:'a' (array delta) vs plain object delta
  if (typeof delta === 'object' && delta !== null) {
    if ((delta as ArrayDelta)._t === 'a') {
      return diffArrayNode(left, right, delta as ArrayDelta, name, depth);
    }
    return diffObjectNode(left, right, delta as ObjectDelta, name, depth);
  }

  return annotateAll(buildHierarchy(right, name, depth), 'unchanged');
}

// ── Object diff ───────────────────────────────────────────────────────────────

function diffObjectNode(
  left: JsonValue,
  right: JsonValue,
  delta: ObjectDelta,
  name: string,
  depth: number,
): DiffHierarchyDatum {
  const leftObj = (left && typeof left === 'object' && !Array.isArray(left))
    ? left as Record<string, JsonValue>
    : {};
  const rightObj = (right && typeof right === 'object' && !Array.isArray(right))
    ? right as Record<string, JsonValue>
    : {};

  // Union of all keys: right order first, then any deleted-only left keys at end
  const rightKeys = Object.keys(rightObj);
  const extraLeftKeys = Object.keys(leftObj).filter((k) => !(k in rightObj));
  const allKeys = [...rightKeys, ...extraLeftKeys];

  let hasChange = false;
  const children: DiffHierarchyDatum[] = [];

  for (const key of allKeys) {
    const subDelta = (delta as Record<string, unknown>)[key] as Delta | undefined;
    const inLeft  = key in leftObj;
    const inRight = key in rightObj;

    let child: DiffHierarchyDatum;
    if (subDelta !== undefined) {
      child = diffNode(
        inLeft  ? leftObj[key]  : null,
        inRight ? rightObj[key] : null,
        subDelta,
        key,
        depth + 1,
      );
    } else if (inLeft && inRight) {
      // Both have it, no delta → unchanged
      child = annotateAll(buildHierarchy(rightObj[key], key, depth + 1), 'unchanged');
    } else if (inRight) {
      child = annotateAll(buildHierarchy(rightObj[key], key, depth + 1), 'added');
    } else {
      child = annotateAll(buildHierarchy(leftObj[key], key, depth + 1), 'removed');
    }

    if (child.diffStatus !== 'unchanged') hasChange = true;
    children.push(child);
  }

  return {
    name,
    type: 'object',
    value: `{${rightKeys.length}}`,
    diffStatus: hasChange ? 'modified' : 'unchanged',
    children,
  };
}

// ── Array diff ────────────────────────────────────────────────────────────────

function diffArrayNode(
  left: JsonValue,
  right: JsonValue,
  delta: ArrayDelta,
  name: string,
  depth: number,
): DiffHierarchyDatum {
  const leftArr  = Array.isArray(left)  ? left  as JsonValue[] : [];
  const rightArr = Array.isArray(right) ? right as JsonValue[] : [];

  // Find deleted old-array positions (underscore keys)
  const deletedOldPositions = new Set<number>();
  for (const key of Object.keys(delta)) {
    if (key === '_t') continue;
    if (key.startsWith('_')) {
      deletedOldPositions.add(parseInt(key.slice(1), 10));
    }
  }

  // Find inserted new-array positions ([newVal] entries)
  const insertedNewPositions = new Set<number>();
  for (const key of Object.keys(delta)) {
    if (key === '_t' || key.startsWith('_')) continue;
    const subD = (delta as Record<string, unknown>)[key];
    if (Array.isArray(subD) && subD.length === 1) {
      insertedNewPositions.add(parseInt(key, 10));
    }
  }

  // Map non-inserted new positions → non-deleted old positions (LCS order)
  const nonDeletedOld = Array.from({ length: leftArr.length }, (_, i) => i)
    .filter((i) => !deletedOldPositions.has(i));
  const newToOld = new Map<number, number>();
  let oldCursor = 0;
  for (let ni = 0; ni < rightArr.length; ni++) {
    if (!insertedNewPositions.has(ni)) {
      if (oldCursor < nonDeletedOld.length) {
        newToOld.set(ni, nonDeletedOld[oldCursor++]);
      }
    }
  }

  let hasChange = false;
  const children: DiffHierarchyDatum[] = [];

  for (let ni = 0; ni < rightArr.length; ni++) {
    const subDelta = (delta as Record<string, unknown>)[String(ni)] as Delta | undefined;
    const oldIdx   = newToOld.get(ni);
    const oldVal   = oldIdx !== undefined ? leftArr[oldIdx] : null;
    const child    = diffNode(oldVal as JsonValue, rightArr[ni], subDelta, `[${ni}]`, depth + 1);
    if (child.diffStatus !== 'unchanged') hasChange = true;
    children.push(child);
  }

  // Append deleted items at the end
  const sortedDeleted = Array.from(deletedOldPositions).sort((a, b) => a - b);
  for (const oldIdx of sortedDeleted) {
    const child = annotateAll(buildHierarchy(leftArr[oldIdx], `[${oldIdx}]`, depth + 1), 'removed');
    hasChange = true;
    children.push(child);
  }

  return {
    name,
    type: 'array',
    value: `[${rightArr.length}]`,
    diffStatus: hasChange ? 'modified' : 'unchanged',
    children,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Stamp every node in a subtree with the given status. */
function annotateAll(datum: JsonHierarchyDatum, status: DiffStatus): DiffHierarchyDatum {
  const d = datum as DiffHierarchyDatum;
  d.diffStatus = status;
  if (d.children) {
    d.children = d.children.map((c) => annotateAll(c, status));
  }
  return d;
}

function getType(v: JsonValue): JsonHierarchyDatum['type'] {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return typeof v as 'string' | 'number' | 'boolean';
}

export function formatValue(v: JsonValue): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return `[${v.length}]`;
  if (typeof v === 'object') return `{${Object.keys(v).length}}`;
  if (typeof v === 'string') return `"${v}"`;
  return String(v);
}
