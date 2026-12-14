// Trusted: administrators and editors, who read all content, approve, mark
// as spam and delete comments.
import { defineProof, type Named, type Proof } from '@gdp-ts/core';
import { Forbidden, type UserId } from '@venda/contract';
import { Effect } from 'effect';
import { canBrowseContent } from './can-browse-content';

const CanModerateComments = defineProof('CanModerateComments');

export interface CanModerateComments<U> extends Proof<
  'CanModerateComments',
  [U]
> {}

export const canModerateComments = <U>(user: Named<U, UserId>) =>
  Effect.flatMap(canBrowseContent(user), access => {
    if (access.kind !== 'CanReadAllContent')
      return Effect.fail(
        new Forbidden({
          reason: 'Only administrators and editors moderate comments'
        })
      );

    const proof: CanModerateComments<U> = CanModerateComments.prove(user);

    return Effect.succeed(proof);
  });
