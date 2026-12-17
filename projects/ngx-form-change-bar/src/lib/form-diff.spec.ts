import { diffPaths, isEqualValue } from './form-diff';

describe('form-diff', () => {
  it('compares nested values structurally', () => {
    expect(isEqualValue({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(isEqualValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(isEqualValue(new Date(0), new Date(0))).toBe(true);
  });

  it('returns no paths for equal values', () => {
    expect(diffPaths({ name: 'A', tags: ['x'] }, { name: 'A', tags: ['x'] })).toEqual([]);
  });

  it('returns the paths of changed leaves', () => {
    const paths = diffPaths(
      { name: 'A', address: { city: 'Hamburg', zip: '20095' } },
      { name: 'B', address: { city: 'Berlin', zip: '20095' } },
    );
    expect(paths).toEqual(['name', 'address.city']);
  });

  it('counts added and removed array entries individually', () => {
    expect(diffPaths({ tags: ['a'] }, { tags: ['a', 'b', 'c'] })).toEqual(['tags.1', 'tags.2']);
    expect(diffPaths({ tags: ['a', 'b'] }, { tags: [] })).toEqual(['tags.0', 'tags.1']);
  });

  it('treats a primitive value as one path', () => {
    expect(diffPaths('a', 'b')).toEqual(['']);
  });
});
