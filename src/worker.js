import { handle } from './app.js';
export default {
  async fetch(req, env) { return (await handle(req, env)) ?? env.ASSETS.fetch(req); },
};
