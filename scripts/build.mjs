#!/usr/bin/env node
import { deflateRawSync } from 'node:zlib';
import { existsSync, watch } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BROWSERS = ['chrome', 'firefox'];
const SHARED_FILES = ['content.js'];
const SHARED_MANIFEST_KEYS = ['manifest_version', 'name', 'version', 'description', 'content_scripts'];

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let value = i;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC_TABLE[i] = value >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries) {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks = [];
  const centralDirectory = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data, { level: 9 });
    const checksum = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralDirectory.push(central, nameBytes);

    offset += local.length + nameBytes.length + compressed.length;
  }

  const centralBytes = Buffer.concat(centralDirectory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, centralBytes, end]);
}

function validateVersion(version) {
  if (typeof version !== 'string' || !/^\d+(\.\d+){0,3}$/.test(version)) {
    throw new Error('version must be 1-4 dot-separated numbers');
  }
  const parts = version.split('.');
  if (parts.some((part) => Number(part) > 65535 || (part.length > 1 && part.startsWith('0')))) {
    throw new Error('version components must be 0-65535 without leading zeros (Chrome requirement)');
  }
}

async function readManifests() {
  const manifests = {};
  for (const browser of BROWSERS) {
    const path = join(ROOT, 'manifests', `${browser}.json`);
    try {
      manifests[browser] = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      throw new Error(`Failed to read ${path}: ${error.message}`);
    }
  }
  return manifests;
}

function validateManifests(manifests) {
  const { chrome, firefox } = manifests;
  for (const key of SHARED_MANIFEST_KEYS) {
    if (JSON.stringify(chrome[key]) !== JSON.stringify(firefox[key])) {
      throw new Error(`manifests/chrome.json and manifests/firefox.json must share the same "${key}"`);
    }
  }
  validateVersion(chrome.version);
  if ('browser_specific_settings' in chrome) {
    throw new Error('browser_specific_settings belongs in manifests/firefox.json only');
  }
  if ('version_name' in firefox) {
    throw new Error('version_name belongs in manifests/chrome.json only');
  }
}

async function build() {
  const manifests = await readManifests();
  validateManifests(manifests);

  for (const file of SHARED_FILES) {
    if (!existsSync(join(ROOT, file))) {
      throw new Error(`Missing shared source file: ${file}`);
    }
  }

  const sharedEntries = await Promise.all(
    SHARED_FILES.map(async (file) => ({ name: file, data: await readFile(join(ROOT, file)) })),
  );

  await rm(join(ROOT, 'dist'), { recursive: true, force: true });

  for (const browser of BROWSERS) {
    const manifest = manifests[browser];
    const outDir = join(ROOT, 'dist', browser);
    await mkdir(outDir, { recursive: true });

    const manifestEntry = {
      name: 'manifest.json',
      data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8'),
    };
    const entries = [manifestEntry, ...sharedEntries];

    for (const entry of entries) {
      await writeFile(join(outDir, entry.name), entry.data);
    }

    const zipName = `yt-speed-button-${browser}-${manifest.version}.zip`;
    await writeFile(join(ROOT, 'dist', zipName), createZip(entries));
    console.log(`Built ${browser} ${manifest.version}: dist/${browser}/, dist/${zipName}`);
  }
}

let building = false;
let rebuildQueued = false;
let debounceTimer = null;

async function runBuild() {
  if (building) {
    rebuildQueued = true;
    return;
  }
  building = true;
  try {
    await build();
  } catch (error) {
    console.error(`Build failed: ${error.message}`);
  } finally {
    building = false;
    if (rebuildQueued) {
      rebuildQueued = false;
      scheduleBuild();
    }
  }
}

function scheduleBuild() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runBuild, 100);
}

if (process.argv.includes('--watch')) {
  watch(join(ROOT, 'manifests'), scheduleBuild);
  watch(ROOT, (_event, filename) => {
    if (filename === 'content.js') scheduleBuild();
  });
  await runBuild();
  console.log('Watching content.js and manifests/ for changes...');
} else {
  try {
    await build();
  } catch (error) {
    console.error(`Build failed: ${error.message}`);
    process.exitCode = 1;
  }
}
