/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'MemorySwipeWidget',
  displayName: 'Memory Swipe',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  frameworks: ['WidgetKit', 'SwiftUI', 'Photos'],
  colors: {
    $accent: { color: '#242A25', darkColor: '#F3F1E7' },
    $widgetBackground: { color: '#F5F2E9', darkColor: '#202720' },
    paper: { color: '#F5F2E9', darkColor: '#202720' },
    ink: { color: '#242A25', darkColor: '#F3F1E7' },
    secondary: { color: '#5F675E', darkColor: '#B7BDB2' },
    terracotta: { color: '#C04E31', darkColor: '#C04E31' },
    lime: { color: '#D8ED91', darkColor: '#D8ED91' },
  },
  // No App Group needed: the widget reads today's memories from Photos itself,
  // using the photo access the user already granted to the app.
  entitlements: {},
};
