// failureFields reads a failed API call's tag and words back off the error.
import { describe, expect, it } from 'vitest';
import { Forbidden } from '../src/auth';
import { Conflict } from '../src/content-write';
import { failureFields } from '../src/failure';

describe('failureFields', () => {
  it('reads a tagged error’s fields, a null SHA included', () => {
    expect(failureFields(new Conflict({ path: 'a.md', sha: null }))).toEqual({
      tag: 'Conflict',
      reason: undefined,
      message: '',
      path: 'a.md',
      sha: undefined
    });
  });

  it('reads a failure’s reason', () => {
    expect(failureFields(new Forbidden({ reason: 'Editors only' }))).toEqual({
      tag: 'Forbidden',
      reason: 'Editors only',
      message: '',
      path: undefined,
      sha: undefined
    });
  });

  it('carries no tag for a failure with none', () => {
    expect(failureFields(new Error('boom')).tag).toBeUndefined();
    expect(failureFields('boom').tag).toBeUndefined();
  });
});
