// Upload App Store screenshots to a version's localization through the ASC API.
//   node tools/asc-screenshots.mjs 1.3.0 en-US
// Uploads tools/screenshots/out/final-01..NN.png as the APP_IPHONE_69 (6.9") set,
// replacing whatever is there, and removes any other iPhone set so the version carries
// one clean 6.9" set (which Apple scales to every smaller iPhone). Idempotent.
import crypto from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const KEY_PATH = process.env.ASC_KEY_PATH ?? 'D:/VM Linux 2/PROJECTS/uzmini-cenu/.secrets/AuthKey_VT9T8N85PX.p8';
const KID = process.env.ASC_KEY_ID ?? 'VT9T8N85PX';
const ISS = process.env.ASC_ISSUER_ID ?? '5cb73313-0bc9-4f59-ab41-723263fae956';
const APP = '6818539794';
const DISPLAY = 'APP_IPHONE_67'; // the 6.7"/6.9" size class; accepts 1320x2868 (iPhone 6.9")
const OUT = path.resolve(import.meta.dirname, 'screenshots', 'out');

const vs = process.argv[2] ?? '1.3.0';
const locale = process.argv[3] ?? 'en-US';

// Ordered list of composed screenshots to upload.
const FILES = [];
for (let i = 1; i <= 10; i++) {
  const f = path.join(OUT, `final-${String(i).padStart(2, '0')}.png`);
  if (existsSync(f)) FILES.push(f);
}
if (!FILES.length) throw new Error(`no final-NN.png in ${OUT} — run capture.mjs + compose.mjs first`);

const key = readFileSync(KEY_PATH, 'utf8');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const data = `${b64({ alg: 'ES256', kid: KID, typ: 'JWT' })}.${b64({ iss: ISS, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' })}`;
  return `${data}.${crypto.sign('SHA256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
async function api(method, p, body) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j?.errors?.map((e) => e.detail) ?? j).slice(0, 600)}`);
  return j;
}

// 1. Locate the editable version + its localization.
const version = (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=10`)).data.find((v) => v.attributes.versionString === vs);
if (!version) throw new Error(`version ${vs} not found`);
const loc = (await api('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?limit=200`)).data.find((l) => l.attributes.locale === locale);
if (!loc) throw new Error(`localization ${locale} not found on ${vs}`);

// 2. Clean existing sets: remove non-6.9" iPhone sets; clear the 6.9" set's shots for a fresh upload.
const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?limit=50`)).data;
let set69 = null;
for (const s of sets) {
  if (s.attributes.screenshotDisplayType === DISPLAY) set69 = s;
  else { await api('DELETE', `/v1/appScreenshotSets/${s.id}`); console.log('removed set', s.attributes.screenshotDisplayType); }
}
if (!set69) {
  set69 = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: DISPLAY }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } } })).data;
  console.log('created set', DISPLAY);
} else {
  const existing = (await api('GET', `/v1/appScreenshotSets/${set69.id}/appScreenshots?limit=50`)).data;
  for (const sh of existing) await api('DELETE', `/v1/appScreenshots/${sh.id}`);
  if (existing.length) console.log('cleared', existing.length, 'old screenshots');
}

// 3. Reserve → upload bytes → commit, for each file in order.
const ids = [];
for (const file of FILES) {
  const bytes = readFileSync(file);
  const fileName = path.basename(file);
  const res = (await api('POST', '/v1/appScreenshots', {
    data: { type: 'appScreenshots', attributes: { fileName, fileSize: bytes.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set69.id } } } },
  })).data;
  for (const op of res.attributes.uploadOperations) {
    const headers = Object.fromEntries((op.requestHeaders ?? []).map((h) => [h.name, h.value]));
    const chunk = bytes.subarray(op.offset, op.offset + op.length);
    const put = await fetch(op.url, { method: op.method, headers, body: chunk });
    if (!put.ok) throw new Error(`upload ${fileName} → ${put.status} ${await put.text()}`);
  }
  const md5 = crypto.createHash('md5').update(bytes).digest('hex');
  await api('PATCH', `/v1/appScreenshots/${res.id}`, { data: { type: 'appScreenshots', id: res.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
  ids.push(res.id);
  console.log('uploaded', fileName);
}

// 4. Pin the display order.
await api('PATCH', `/v1/appScreenshotSets/${set69.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
console.log(`done: ${ids.length} screenshots on ${vs} ${locale} (${DISPLAY})`);
