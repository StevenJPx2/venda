import { useKV } from 'nitro/kv';
import { appLoader } from '../src/app';
import { target } from '../src/cloudflare';

/** The storage mounts nitro.config.ts declares. */
export const mounts = () => ({
  migrations: useKV('assets:migrations'),
  keyValue: useKV('kv'),
  media: useKV('media'),
  reads: useKV('reads')
});

/** The app for this isolate, on D1. */
export const venda = appLoader(target, mounts, () => process.env);
