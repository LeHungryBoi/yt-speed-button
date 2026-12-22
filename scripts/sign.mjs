import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'dist', 'firefox');
const artifactsDir = path.join(root, 'dist');

// Load KEY=VALUE pairs from .env without echoing the values.
function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadEnvFile(path.join(root, '.env'));

if (!existsSync(path.join(sourceDir, 'manifest.json'))) {
  console.error('dist/firefox/manifest.json not found. Run `npm run build` first.');
  process.exit(1);
}

if (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET) {
  console.error(
    'Missing AMO credentials. Copy .env.example to .env and set WEB_EXT_API_KEY and WEB_EXT_API_SECRET.'
  );
  process.exit(1);
}

const args = process.argv.slice(2);
let channel = process.env.WEB_EXT_CHANNEL || 'unlisted';
const channelIndex = args.indexOf('--channel');
if (channelIndex !== -1 && args[channelIndex + 1]) {
  channel = args[channelIndex + 1];
}

if (channel !== 'listed' && channel !== 'unlisted') {
  console.error(`Invalid channel "${channel}". Use "listed" or "unlisted".`);
  process.exit(1);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const quote = (value) => `"${String(value).replace(/"/g, '\\"')}"`;
// Listed versions go through AMO review, which can take a long time; submit and exit instead of polling.
const approvalArgs = channel === 'listed' ? ' --approval-timeout 0' : '';
const command = `${npx} -y web-ext sign --source-dir ${quote(sourceDir)} --artifacts-dir ${quote(artifactsDir)} --channel ${quote(channel)} --no-input${approvalArgs}`;

const result = spawnSync(command, {
  cwd: root,
  env: process.env,
  stdio: 'inherit',
  shell: true,
});

process.exit(result.status ?? 1);
