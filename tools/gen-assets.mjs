// Offline AI art asset generator for Koma Sakuga Fishing using Kedaya OpenAI-compatible Images API.
// Reads credentials strictly from local .env.local (never bundled into frontend or committed to git).
//
// Usage:
//   node tools/gen-assets.mjs --only=spot1_scene,spot1_fish_a,set01_bamboo   # Style test
//   node tools/gen-assets.mjs --concurrency=3                                # Generate all missing assets
//   node tools/gen-assets.mjs --force --only=spot1_scene                     # Regenerate specific asset

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_JOBS, STYLE_BIBLE_SCENE, STYLE_BIBLE_SPRITE } from './asset-spec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = join(ROOT, 'tools', '_raw_assets');

function loadEnv() {
  const envPath = join(ROOT, '.env.local');
  const env = { ...process.env };
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

const ENV = loadEnv();
const BASE_URL = (ENV.IMAGE_BASE_URL || 'https://kedaya.ai/v1').replace(/\/+$/, '');
const API_KEY = ENV.IMAGE_API_KEY;
const MODEL = ENV.IMAGE_MODEL || 'gpt-image-2.6-flare';

if (!API_KEY) {
  console.error('Missing IMAGE_API_KEY in .env.local or environment.');
  process.exit(1);
}

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);

const onlySet = args.only ? new Set(args.only.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const force = args.force === 'true';
const concurrency = Math.max(1, Math.min(6, Number(args.concurrency || 2)));

mkdirSync(RAW_DIR, { recursive: true });
writeFileSync(join(RAW_DIR, '_spec_export.json'), JSON.stringify(ASSET_JOBS, null, 2));

function buildPrompt(job) {
  if (job.kind === 'scene') {
    return `${STYLE_BIBLE_SCENE}\n\nScene brief:\n${job.prompt}`;
  }
  return `${STYLE_BIBLE_SPRITE}\n\nGrid layout: EXACTLY ${job.cols} columns by ${job.rows} rows (${job.items.length} distinct items), evenly spaced in invisible cells with wide empty margins between every item so nothing overlaps or touches the edges. No grid lines, no boxes, no numbers, no text labels.\n\nItems in reading order (left to right, top row to bottom row):\n${job.items.map((it, idx) => `${idx + 1}. ${it.prompt}`).join('\n')}`;
}

async function generateOne(job) {
  const outPng = join(RAW_DIR, `${job.id}.png`);
  if (!force && existsSync(outPng)) {
    console.log(`[SKIP] ${job.id} (already exists)`);
    return { id: job.id, status: 'skipped' };
  }

  const prompt = buildPrompt(job);
  const body = {
    model: MODEL,
    prompt,
    n: 1,
    size: job.size || '1536x1024',
    quality: job.quality || 'medium',
  };
  if (job.kind !== 'scene') {
    body.background = 'transparent';
    body.output_format = 'png';
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const t0 = Date.now();
      console.log(`[GEN ] ${job.id} (${body.size}, attempt ${attempt})...`);
      const res = await fetch(`${BASE_URL}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${API_KEY}`,
        },
        body: JSON.stringify(body),
      });

      const text = await res.text();
      if (!res.ok) {
        // Retry once without background/output_format if gateway rejects those optional OpenAI fields
        if (attempt === 1 && res.status === 400 && (body.background || body.output_format)) {
          console.warn(`[WARN] ${job.id} returned 400; retrying without background/output_format params...`);
          delete body.background;
          delete body.output_format;
          continue;
        }
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
      }

      const json = JSON.parse(text);
      const item = json?.data?.[0];
      if (!item) throw new Error(`Empty data array: ${text.slice(0, 300)}`);

      let buf;
      if (item.b64_json) {
        buf = Buffer.from(item.b64_json, 'base64');
      } else if (item.url) {
        const imgRes = await fetch(item.url);
        if (!imgRes.ok) throw new Error(`Download URL HTTP ${imgRes.status}`);
        buf = Buffer.from(await imgRes.arrayBuffer());
      } else {
        throw new Error('Neither b64_json nor url in response');
      }

      writeFileSync(outPng, buf);
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`[DONE] ${job.id} -> ${(buf.length / 1024).toFixed(1)} KB in ${sec}s`);
      return { id: job.id, status: 'ok' };
    } catch (err) {
      lastErr = err;
      console.error(`[FAIL] ${job.id} attempt ${attempt}: ${err.message}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 2500 * attempt));
    }
  }
  return { id: job.id, status: 'error', error: lastErr?.message };
}

async function main() {
  const jobs = onlySet ? ASSET_JOBS.filter((j) => onlySet.has(j.id)) : ASSET_JOBS;
  if (!jobs.length) {
    console.error('No matching jobs found.');
    process.exit(1);
  }
  console.log(`Running ${jobs.length} jobs with model=${MODEL}, concurrency=${concurrency}`);

  const results = [];
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      results.push(await generateOne(job));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));

  const failed = results.filter((r) => r.status === 'error');
  console.log(`\nSummary: ok=${results.filter((r) => r.status === 'ok').length}, skipped=${results.filter((r) => r.status === 'skipped').length}, failed=${failed.length}`);
  if (failed.length) {
    for (const f of failed) console.error(` - ${f.id}: ${f.error}`);
    process.exit(1);
  }
}

main();
