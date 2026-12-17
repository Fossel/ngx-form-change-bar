/**
 * Small, dependency-free helpers to compare two form values.
 *
 * Changed "leaves" (primitive values) are counted. If someone types a value
 * back to its original, the field no longer counts as changed, unlike
 * `control.dirty`, which stays `true`.
 */

/** A path to a changed value, e.g. `address.city` or `tags.2`. */
export type ChangePath = string;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Compares two values structurally (objects, arrays, dates, primitives). */
export function isEqualValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => isEqualValue(item, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return (
      keysA.length === keysB.length &&
      keysA.every(
        (key) => Object.prototype.hasOwnProperty.call(b, key) && isEqualValue(a[key], b[key]),
      )
    );
  }
  return false;
}

/**
 * Returns the paths of all values that differ between `baseline` and `current`.
 * Added or removed entries (e.g. in a FormArray) count as one change each.
 */
export function diffPaths(baseline: unknown, current: unknown, prefix = ''): ChangePath[] {
  if (isEqualValue(baseline, current)) {
    return [];
  }

  const bothArrays = Array.isArray(baseline) && Array.isArray(current);
  const bothObjects = isPlainObject(baseline) && isPlainObject(current);

  if (!bothArrays && !bothObjects) {
    return [prefix];
  }

  const base = baseline as Record<string, unknown>;
  const curr = current as Record<string, unknown>;
  const keys = new Set([...Object.keys(base), ...Object.keys(curr)]);
  const paths: ChangePath[] = [];

  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const inBase = Object.prototype.hasOwnProperty.call(base, key);
    const inCurr = Object.prototype.hasOwnProperty.call(curr, key);
    if (inBase !== inCurr) {
      paths.push(path);
    } else {
      paths.push(...diffPaths(base[key], curr[key], path));
    }
  }
  return paths;
}

/** Reads a value by dot path (`address.city`, `skills.0`). Empty path returns `value` itself. */
export function valueAt(value: unknown, path: ChangePath): unknown {
  if (!path) {
    return value;
  }
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, value);
}

/** Deep copy for form values (structuredClone, with fallback). */
export function cloneValue<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}
