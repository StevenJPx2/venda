import { registerPlugins } from '@venda/admin';
import preset from '@venda/preset-default';
import example from 'venda-plugin-example';

// This is the build-time choice of plugins: their pages, views and editors.
// No screen loads until it is shown. A site plugin listed after the preset
// replaces the preset's view or editor for the kinds it serves.
// venda-plugin-example, installed from GitHub, checks the plugin API from
// outside this repository: every build typechecks it, and `pnpm try` shows it.
export const registry = registerPlugins(
  import.meta.env.VITE_VENDA_EXAMPLE_PLUGIN === '1'
    ? [...preset, example]
    : preset
);
