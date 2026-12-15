# Databases

Venda keeps content, people and settings in SQLite. A site picks where that SQLite lives.

| Database | When to pick it | Default |
|---|---|---|
| D1 (`VENDA_DB`) | Most sites | Yes |
| A Durable Object's SQLite (`VENDA_SITE`) | One database per site, kept next to the code that serves it | No |

## D1

- `pnpm deploy:site <site.wrangler.json> --setup` creates the database and writes its id into the file.
- Writes that must land together go in one D1 batch.

## A Durable Object

- Every API request goes to one object, `VendaSite`, which runs the app on its own SQLite.
- The admin's files are still served by the Worker, without waking the object.
- Writes that must land together go in one SQLite transaction.
- Migrations run inside the object when it starts, as they do on D1.
- The daily trash purge runs inside the object too.

Add these to the site's Wrangler settings (`site.wrangler.json`):

```json
{
  "d1_databases": [],
  "durable_objects": {
    "bindings": [{ "name": "VENDA_SITE", "class_name": "VendaSite" }]
  },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["VendaSite"] }]
}
```

- `"d1_databases": []` drops the default D1 binding, so `--setup` creates no database.
- With `VENDA_SITE` bound, the Worker always uses the object. Without it, D1.
- Keep the `migrations` entry once deployed: Cloudflare needs it to keep the object's data.

## Moving between them

- There is no live switch. Export the content from one site and import it into the other:
  - `venda pull` from the old site, then `venda import` into the new one.
- People, tokens and sessions do not move. Invite people again on the new site.
