/**
 * Kleine, abhängigkeitsfreie Helfer, um zwei Formularwerte zu vergleichen.
 *
 * Gezählt werden geänderte "Blätter" (primitive Werte). Tippt jemand einen Wert
 * zurück auf den Ausgangswert, zählt das Feld nicht mehr als geändert –
 * anders als `control.dirty`, das dauerhaft `true` bleibt.
 */

/** Ein Pfad zu einem geänderten Wert, z. B. `address.city` oder `tags.2`. */
export type ChangePath = string;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Vergleicht zwei Werte strukturell (Objekte, Arrays, Datum, Primitive). */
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
 * Liefert die Pfade aller Werte, die sich zwischen `baseline` und `current` unterscheiden.
 * Neue oder entfernte Einträge (z. B. in einem FormArray) zählen je als eine Änderung.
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

/** Tiefe Kopie für Formularwerte (structuredClone, mit Fallback). */
export function cloneValue<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}
