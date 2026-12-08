/**
 * Owner 2026-12-08: "Other items" is a chip on the order page's category
 * bar, so adding one no longer means scrolling to the end of the catalog.
 */
import { describe, expect, test } from 'bun:test';
import {
  WHOLE_CATALOG,
  pickCategory,
  showAll,
  showExtras,
  typeSearch,
} from '../catalogView';

describe('what the order list shows', () => {
  test('starts on the whole catalog', () => {
    expect(WHOLE_CATALOG).toEqual({ category: null, search: '', extrasOnly: false });
  });

  test('"Other items" shows them alone: no category, no search', () => {
    const narrowed = typeSearch(pickCategory(WHOLE_CATALOG, 'meat'), 'beef');
    expect(narrowed).toEqual({ category: 'meat', search: 'beef', extrasOnly: false });
    expect(showExtras()).toEqual({ category: null, search: '', extrasOnly: true });
  });

  test('a category chip goes back to the catalog', () => {
    expect(pickCategory(showExtras(), 'meat')).toEqual({
      category: 'meat',
      search: '',
      extrasOnly: false,
    });
  });

  test('"All" goes back to the whole catalog and clears the search', () => {
    expect(showAll()).toEqual(WHOLE_CATALOG);
  });

  test('typing a search goes back to the catalog; an empty field does not', () => {
    expect(typeSearch(showExtras(), 'bee')).toEqual({
      category: null,
      search: 'bee',
      extrasOnly: false,
    });
    expect(typeSearch(showExtras(), '').extrasOnly).toBe(true);
    expect(typeSearch(showExtras(), '  ').extrasOnly).toBe(true);
  });

  test('a search keeps the picked category', () => {
    expect(typeSearch(pickCategory(WHOLE_CATALOG, 'meat'), 'bee')).toEqual({
      category: 'meat',
      search: 'bee',
      extrasOnly: false,
    });
  });
});
