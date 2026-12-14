// Memory Swipe weekly owner report — see core.mjs. No backend: App Store sales + Apple App Analytics.
import { runReport } from './core.mjs';
await runReport({
  name: 'Memory Swipe', appId: '6818539794', sku: null, tint: '#eef3dc',
  people: 'devices', peopleCap: 'Active devices', countLabel: 'Sessions',
  footnote: 'Sessions, active devices and deletions come from Apple App Analytics, which only counts people who agreed to share analytics with developers, so real numbers are higher. Apple publishes them 1–2 days late.',
  sections: ({ row, p }) => `<h3 style="margin:20px 0 6px">App Store page</h3><table style="font-size:14px">
${row('Seen in search & browse (impressions)', p.available ? p.impressions : '–')}${row('Product page views', p.available ? p.pageViews : '–')}
${row('Sessions', p.available ? p.sessions : '–')}${row('Installs / deletions (sharing users)', p.available ? `${p.installs} / ${p.deletions}` : '–')}</table>`,
});
