// App Store listing (EN) for Memory Swipe, applied through the App Store Connect API.
//   node tools/asc-marketing.mjs promo            → promotional text on the live version (no review needed)
//   node tools/asc-marketing.mjs version 1.1.1    → create/refresh that version: subtitle, description,
//                                                    keywords, promo text, What's New, URLs
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

const KEY_PATH = process.env.ASC_KEY_PATH ?? 'D:/VM Linux 2/PROJECTS/uzmini-cenu/.secrets/AuthKey_VT9T8N85PX.p8';
const KID = process.env.ASC_KEY_ID ?? 'VT9T8N85PX';
const ISS = process.env.ASC_ISSUER_ID ?? '5cb73313-0bc9-4f59-ab41-723263fae956';
const APP = '6818539794';

export const LISTING = {
  name: 'Memory Swipe: Photo Cleanup', // 30-char limit: "Memory Swipe: Free Photo Cleanup" is 32
  subtitle: 'Free Photo Cleaner & Memories', // 29/30
  promotionalText:
    'FREE until 1 January 2027! Swipe through your camera roll, keep the moments that matter and free up storage. Private, on your iPhone, nothing deleted without review.',
  keywords: 'delete,storage,space,declutter,gallery,camera roll,album,organize,sort,remove,throwback,video,tidy',
  whatsNew:
    'Memory Swipe is FREE until 1 January 2027 — download now and keep it.\n• "On this day": rediscover photos from today\'s date in past years.\n• Daily memory reminder.\n• Favourite button that saves to Photos.\n• Fixes and polish.',
  description: `FREE UNTIL 1 JANUARY 2027 — get Memory Swipe now at no cost.

Your camera roll is full of moments you have not looked at in years, and your iPhone storage is full too. Memory Swipe turns photo cleanup into a small, calm ritual: one photo at a time, like flipping through a stack of prints.

Swipe right to keep. Swipe left to set aside. That is the whole gesture.

FREE UP STORAGE, SAFELY
Nothing is deleted by a swipe. Everything you set aside waits in Review for one last look. Tap any photo to restore it. Deletion happens only after you confirm, and iOS keeps deleted items in Recently Deleted for up to 30 days.

ON THIS DAY
See photos taken on today's date in past years, with an optional gentle daily reminder on days that have memories. Tap the heart on any photo to add it to Favourites in the Photos app.

SHORT SESSIONS
Each session is up to 20 memories, with a ribbon that records every decision. Undo and Skip are always one tap away. Stop whenever you like; your place is saved after every decision.

YOUR LIBRARY, YOUR WAY
• Surprise me: a shuffled session from your whole library
• Photos, videos, short videos and long videos
• By month, so you can revisit one chapter at a time
• By album
• Favourites are protected by default

PRIVATE BY DESIGN
No account. No uploads. No ads. No analytics. The app makes no network requests at all; your photos never leave your phone.

THOUGHTFUL DETAILS
• Videos play in place
• Works with full or limited photo access
• Light and dark appearance
• VoiceOver, Dynamic Type and Reduce Motion supported
• English and Latvian

Clean up your camera roll, rediscover your memories and make room for more. Free until 1 January 2027.`,
  supportUrl: 'https://mortukans.github.io/memory-swipe/support/',
  marketingUrl: 'https://mortukans.github.io/memory-swipe/',
  privacyUrl: 'https://mortukans.github.io/memory-swipe/privacy/',
};

for (const [k, max] of [['name', 30], ['subtitle', 30], ['promotionalText', 170], ['keywords', 100], ['description', 4000], ['whatsNew', 4000]]) {
  if (LISTING[k].length > max) throw new Error(`${k} is ${LISTING[k].length} chars (max ${max})`);
}

const key = readFileSync(KEY_PATH, 'utf8');
const now = Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const data = `${b64({ alg: 'ES256', kid: KID, typ: 'JWT' })}.${b64({ iss: ISS, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' })}`;
const token = `${data}.${crypto.sign('SHA256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
async function api(method, p, body) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j?.errors?.map((e) => e.detail) ?? j).slice(0, 600)}`);
  return j;
}
const versions = async () => (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
async function enLoc(versionId) {
  const locs = (await api('GET', `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`)).data;
  return locs.find((l) => l.attributes.locale === 'en-US');
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'promo') {
  const live = (await versions()).find((v) => v.attributes.appStoreState === 'READY_FOR_SALE');
  const loc = await enLoc(live.id);
  await api('PATCH', `/v1/appStoreVersionLocalizations/${loc.id}`, {
    data: { type: 'appStoreVersionLocalizations', id: loc.id, attributes: { promotionalText: LISTING.promotionalText } },
  });
  console.log(`promotional text set on live ${live.attributes.versionString}`);
}

if (cmd === 'version') {
  const vs = arg ?? '1.1.1';
  let v = (await versions()).find((x) => x.attributes.versionString === vs);
  if (!v) {
    v = (
      await api('POST', '/v1/appStoreVersions', {
        data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: vs, releaseType: 'AFTER_APPROVAL' }, relationships: { app: { data: { type: 'apps', id: APP } } } },
      })
    ).data;
    console.log('created version', vs);
  }
  const loc = await enLoc(v.id);
  await api('PATCH', `/v1/appStoreVersionLocalizations/${loc.id}`, {
    data: {
      type: 'appStoreVersionLocalizations',
      id: loc.id,
      attributes: {
        description: LISTING.description,
        keywords: LISTING.keywords,
        promotionalText: LISTING.promotionalText,
        whatsNew: LISTING.whatsNew,
        supportUrl: LISTING.supportUrl,
        marketingUrl: LISTING.marketingUrl,
      },
    },
  });
  console.log('version text updated');
  // App info (name/subtitle) — the editable appInfo is the one not READY_FOR_SALE.
  const infos = (await api('GET', `/v1/apps/${APP}/appInfos`)).data;
  const info = infos.find((i) => (i.attributes.appStoreState ?? i.attributes.state) !== 'READY_FOR_SALE') ?? infos[0];
  const il = (await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations`)).data.find((l) => l.attributes.locale === 'en-US');
  await api('PATCH', `/v1/appInfoLocalizations/${il.id}`, {
    data: { type: 'appInfoLocalizations', id: il.id, attributes: { name: LISTING.name, subtitle: LISTING.subtitle, privacyPolicyUrl: LISTING.privacyUrl } },
  });
  console.log('name/subtitle updated on app info', info.attributes.appStoreState ?? info.attributes.state);
}
