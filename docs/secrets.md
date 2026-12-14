# Secrets and rotation

What a Venda install keeps secret, where each lives, and how to replace it.

## Rules

- Secrets go in Worker secrets (`wrangler secret put`), never in `vars` or in the Wrangler settings file.
- Venda stores only hashes of the secrets it hands out: API tokens, invitation links and preview links.
- Passwords are stored as PBKDF2 hashes.
- Sessions live in the `keyValue` mount (Workers KV), 30 days at most.

## The recovery owner

- `VENDA_OWNER_EMAIL` (a variable) and `VENDA_OWNER_PASSWORD` (a secret, 12 characters or more).
- Signing in with them always works, and makes that account an active administrator again.
- Use it to get back in when every administrator is locked out.
- To rotate:
  1. `wrangler secret put VENDA_OWNER_PASSWORD --config <the site's wrangler.json>`
  2. The Worker restarts with the new password; the old one stops working at once.
- If it may have leaked, rotate it first, then check Settings → People for administrators you do not know.

## People's passwords and sessions

- Changing your password signs you out everywhere else.
- Changing someone's role, or disabling them, ends all their sessions.
- A disabled person's API tokens stop working too.

## API tokens

- Each acts as the person who made it. The secret is shown once; Venda keeps its hash.
- To rotate: make a new token (Settings → API tokens), put it where the old one was (`VENDA_TOKEN`, CI secrets), then revoke the old one.
- The list shows when each was last used: revoke the ones nobody uses.

## Links Venda hands out

- Invitation links last 7 days; revoke one under Settings → People before then.
- Preview links last 1 hour.

## Storage credentials

- `VENDA_STORAGE` may hold a Cloudflare API token (the `cloudflare-kv-http` driver). Set it as a secret.
- To rotate: make a new token in Cloudflare, `wrangler secret put VENDA_STORAGE` with it, then delete the old token.
- Bindings (D1, KV, R2, Images) have no secret: the Worker reaches them through Cloudflare.

## Deploying

- `pnpm deploy:site` and CI use a Cloudflare API token (`CLOUDFLARE_API_TOKEN`). Give it only Workers, D1, KV and R2 rights on the site's account.
- To rotate: make the new token, update CI's secret, run a deploy, then delete the old token.

## If something leaked

1. Rotate the owner password.
2. Revoke every API token, then make new ones.
3. Disable and re-enable each person: their sessions end.
4. Rotate the storage and deploy tokens.
