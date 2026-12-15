// The address a request came from, for counting comment posts and sign-in
// attempts. On Workers, Cloudflare's edge sets cf-connecting-ip and a client
// cannot forge it, so it is trusted there. Elsewhere a client can set that
// header itself, so the first address a proxy forwarded, or the socket's
// own address, is used instead. Bucketing by /64 happens in the core.
import { Effect, Option } from 'effect';
import { HttpServerRequest } from 'effect/http';

const firstForwarded = (value: string | undefined) =>
  value
    ?.split(',')
    .map(each => each.trim())
    .find(each => each !== '');

const onWorkers = () =>
  (globalThis.navigator?.userAgent ?? '').includes('Cloudflare-Workers');

/** The client address of the current request, or `unknown` when none is known. */
export const clientAddress = Effect.map(
  HttpServerRequest.HttpServerRequest,
  request => {
    const { headers } = request;

    if (onWorkers()) return headers['cf-connecting-ip'] ?? 'unknown';

    return (
      firstForwarded(headers['x-forwarded-for']) ??
      firstForwarded(headers['x-real-ip']) ??
      Option.getOrUndefined(request.remoteAddress) ??
      'unknown'
    );
  }
);
