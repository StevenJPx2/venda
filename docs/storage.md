# Storage

Venda keeps three kinds of things outside its database. Each lives in a Nitro storage mount.

| Mount | What it holds | Default |
|---|---|---|
| `keyValue` | Sessions and sign-in attempts | Workers KV (`VENDA_KV`) |
| `media` | The media library's files | R2 (`VENDA_MEDIA`) |
| `reads` | Public reads kept between writes | Memory, in each isolate |

## Choosing other stores

- Set `VENDA_STORAGE` to JSON that names a driver for any mount.
- Mounts you leave out keep their default.
- A bad value stops the app from starting, and the log says why.

Media in Workers KV, for an account without R2:

```json
{ "media": { "driver": "cloudflare-kv-binding", "binding": "VENDA_KV", "base": "media" } }
```

- Workers KV holds files up to 25 MB.
- Drop the R2 bucket from the install's Wrangler settings (`"r2_buckets": []`).

## Drivers

- `cloudflare-kv-binding`: a Workers KV namespace bound to the Worker. Takes `binding` and an optional `base`.
- `cloudflare-r2-binding`: an R2 bucket bound to the Worker. Takes `binding` and an optional `base`.
- `cloudflare-kv-http`: Workers KV through Cloudflare's API. Takes `accountId`, `namespaceId`, `apiToken` and an optional `base`.
  - Set it as a secret (`wrangler secret put VENDA_STORAGE`): the token is in it.
- `memory`: kept in the isolate, gone when it stops. Only for `reads`, or for trying things out.

## Not yet

- S3-compatible stores and Redis (Upstash) need a library each (`aws4fetch`, `@upstash/redis`). They come once those are approved.
- Filesystem storage needs a Node server; Venda runs on Workers only.
