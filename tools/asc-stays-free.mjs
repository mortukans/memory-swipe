// Replaces "FREE until 1 January 2027" in the App Store texts with wording that has no date
// (store/stays-free/listing.json). Shows before/after only, unless --publish is given.
//   node tools/asc-stays-free.mjs promo                      preview the promotional texts of the live version
//   node tools/asc-stays-free.mjs promo --publish            publish them (live at once, no App Review)
//   node tools/asc-stays-free.mjs description 1.3.1          preview the descriptions for the next version
//   node tools/asc-stays-free.mjs description 1.3.1 --publish  write them (creates the version if needed);
//                                                            public only after App Review approves that version
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

const KEY_PATH = process.env.ASC_KEY_PATH ?? 'D:/VM Linux 2/PROJECTS/uzmini-cenu/.secrets/AuthKey_VT9T8N85PX.p8';
const KID = process.env.ASC_KEY_ID ?? 'VT9T8N85PX';
const ISS = process.env.ASC_ISSUER_ID ?? '5cb73313-0bc9-4f59-ab41-723263fae956';
const APP = '6818539794';
const DATED = /2027/;
const L = JSON.parse(readFileSync(new URL('../store/stays-free/listing.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2);
const publish = args.includes('--publish');
const [mode, target] = args.filter((a) => !a.startsWith('--'));
if (mode !== 'promo' && !(mode === 'description' && target)) throw new Error('usage: promo | description <version>  [--publish]');

const key = readFileSync(KEY_PATH, 'utf8');
const now = Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const data = `${b64({ alg: 'ES256', kid: KID, typ: 'JWT' })}.${b64({ iss: ISS, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
const token = `${data}.${crypto.sign('SHA256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
async function api(method, p, body) {
  if (method !== 'GET' && !publish) throw new Error('refusing to write without --publish');
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j?.errors?.map((e) => e.detail) ?? j).slice(0, 500)}`);
  return j;
}
const locsOf = async (id) => (await api('GET', `/v1/appStoreVersions/${id}/appStoreVersionLocalizations?limit=200`)).data;

const versions = (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=20`)).data;
const live = versions.find((v) => v.attributes.appStoreState === 'READY_FOR_SALE'); // newest first
const liveLocs = await locsOf(live.id);

// Work out every change first and stop before writing anything if one does not fit.
const plan = liveLocs.map((l) => {
  const { locale, promotionalText, description } = l.attributes;
  const n = L[locale];
  if (!n) throw new Error(`no replacement text for ${locale}`);
  const [first, ...rest] = description.split('\n');
  const change = mode === 'promo'
    ? { promotionalText: n.promotionalText }
    : { promotionalText: n.promotionalText, whatsNew: n.whatsNew, description: [DATED.test(first) ? n.firstLine : first, ...rest].join('\n') };
  for (const [k, max] of [['promotionalText', 170], ['whatsNew', 4000], ['description', 4000]]) {
    if (!change[k]) continue;
    if (change[k].length > max) throw new Error(`${locale}.${k} is longer than ${max}`);
    if (DATED.test(change[k])) throw new Error(`${locale}.${k} still contains the date`);
  }
  console.log(`\n${locale}\n  - ${mode === 'promo' ? promotionalText : first}\n  + ${mode === 'promo' ? change.promotionalText : change.description.split('\n')[0]}`);
  return { id: l.id, locale, attributes: change };
});
if (plan.length !== Object.keys(L).length) throw new Error(`the live version has ${plan.length} languages, expected ${Object.keys(L).length}`);
console.log(`\n${plan.length} languages checked, live version ${live.attributes.versionString}.`);

if (!publish) console.log('PREVIEW ONLY: nothing was changed. Add --publish to write it.');
else {
  if (mode === 'description' && target === live.attributes.versionString) throw new Error(`${target} is already live; name the next version`);
  let targetLocs = liveLocs;
  if (mode === 'description') {
    let v = versions.find((x) => x.attributes.versionString === target);
    if (!v) v = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: target, releaseType: 'AFTER_APPROVAL' }, relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
    targetLocs = await locsOf(v.id); // Apple copies the languages and screenshots of the previous version
  }
  // Every language must be there before the first one is written.
  const missing = plan.filter((p) => !targetLocs.some((x) => x.attributes.locale === p.locale)).map((p) => p.locale);
  if (missing.length) throw new Error(`missing on the target version: ${missing.join(', ')}`);
  for (const p of plan) {
    const l = targetLocs.find((x) => x.attributes.locale === p.locale);
    await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: p.attributes } });
    console.log('written', p.locale);
  }
}
