import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Del 284: appen visar vilken version den är byggd av (senaste Del i git) och när — så syns det i telefonen om
// den senaste versionen har hämtats
const version = (() => {
  try {
    const amne = execSync('git log -1 --format=%s', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return /^Del \d+/.exec(amne)?.[0] ?? amne.slice(0, 40);
  } catch { return 'okänd'; }
})();

export default defineConfig({
  // Del 252: App.tsx är större än 500 kB — utan compact: false skriver Babel en rad om det vid varje start
  plugins: [react({ babel: { compact: false } })],
  base: './',
  define: { __CP_VERSION__: JSON.stringify(version), __CP_BYGGD__: JSON.stringify(new Date().toISOString()) },
  resolve: { alias: { '@planner/kernel': resolve(__dirname, '../kernel/src/index.ts') } },
});
