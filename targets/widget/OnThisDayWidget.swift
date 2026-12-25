import Photos
import SwiftUI
import UIKit
import WidgetKit

// "On this day" Home Screen widget.
//
// Reads the Photos library directly with the access the user already granted to
// Memory Swipe (no App Group, no data copied out of the app). Shows one photo taken
// on today's date in a past year, rotates through the day's memories every few
// hours, and refreshes itself just after midnight. Tapping opens today's session.

// MARK: - Localisation (EN / LV, following the device language)

private enum L {
  static var isLatvian: Bool { (Locale.preferredLanguages.first ?? "en").hasPrefix("lv") }
  static var onThisDay: String { isLatvian ? "Šajā dienā" : "On this day" }
  static var widgetDescription: String {
    isLatvian ? "Bilde, kas uzņemta šajā datumā iepriekšējos gados." : "A photo taken on today's date in past years."
  }
  static var noMemories: String { isLatvian ? "Šodien atmiņu nav" : "No memories today" }
  static var noMemoriesBody: String {
    isLatvian ? "Bildes no šīs dienas parādīsies šeit." : "Photos from this date will appear here."
  }
  static var noAccess: String { isLatvian ? "Atver Memory Swipe" : "Open Memory Swipe" }
  static var noAccessBody: String {
    isLatvian ? "Atļauj piekļuvi bildēm, lai redzētu atmiņas." : "Allow photo access to see your memories."
  }
  static func yearsAgo(_ n: Int) -> String {
    if isLatvian {
      if n == 1 { return "Pirms gada" }
      let lastTwo = n % 100
      let last = n % 10
      return (last == 1 && lastTwo != 11) ? "Pirms \(n) gada" : "Pirms \(n) gadiem"
    }
    return n == 1 ? "1 year ago" : "\(n) years ago"
  }
  static func more(_ n: Int) -> String { isLatvian ? "+\(n) vēl" : "+\(n) more" }
}

// MARK: - Model

struct MemoryEntry: TimelineEntry {
  enum Kind { case memory, empty, noAccess }
  let date: Date
  let kind: Kind
  let image: UIImage?
  let yearsAgo: Int
  let total: Int
}

private let deepLink = URL(string: "memoryswipe:///swipe?kind=on-this-day")!

/// Always Gregorian, like the app: a device set to another calendar (Japanese, Persian…)
/// would otherwise look up the wrong day.
private var gregorian: Calendar {
  var c = Calendar(identifier: .gregorian)
  c.timeZone = .current
  return c
}

private func onThisDayAssets(for day: Date) -> [PHAsset] {
  let cal = gregorian
  let today = cal.dateComponents([.year, .month, .day], from: day)
  guard let year = today.year, let month = today.month, let dayOfMonth = today.day else { return [] }
  var ranges: [NSPredicate] = []
  for back in 1...40 {
    var c = DateComponents()
    c.year = year - back
    c.month = month
    c.day = dayOfMonth
    // Skip dates that do not exist that year (29 February).
    guard let start = cal.date(from: c), cal.component(.day, from: start) == dayOfMonth,
          let end = cal.date(byAdding: .day, value: 1, to: start) else { continue }
    ranges.append(NSPredicate(format: "creationDate >= %@ AND creationDate < %@", start as NSDate, end as NSDate))
  }
  guard !ranges.isEmpty else { return [] }
  let options = PHFetchOptions()
  options.predicate = NSCompoundPredicate(andPredicateWithSubpredicates: [
    NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue),
    NSCompoundPredicate(orPredicateWithSubpredicates: ranges),
  ])
  options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
  options.fetchLimit = 80
  var out: [PHAsset] = []
  PHAsset.fetchAssets(with: options).enumerateObjects { asset, _, _ in
    if !asset.mediaSubtypes.contains(.photoScreenshot) { out.append(asset) }
  }
  return out
}

/// The photo, cropped to the widget's shape at the widget's size. WidgetKit refuses an entry whose
/// picture has too many pixels and keeps showing the grey placeholder instead; Photos fills the
/// short side only, so a panorama (or a loosely sized rendition) could come back far too large.
private func loadImage(_ asset: PHAsset, fitting size: CGSize) -> UIImage? {
  let options = PHImageRequestOptions()
  options.isSynchronous = true
  options.deliveryMode = .highQualityFormat
  options.resizeMode = .fast
  options.isNetworkAccessAllowed = false // widgets must not download from iCloud
  let scale = min(2, 900 / max(size.width, size.height, 1))
  let target = CGSize(width: max(1, (size.width * scale).rounded()), height: max(1, (size.height * scale).rounded()))
  var result: UIImage?
  PHImageManager.default().requestImage(for: asset, targetSize: target, contentMode: .aspectFill, options: options) { image, _ in
    result = image
  }
  guard let image = result, image.size.width > 0, image.size.height > 0 else { return nil }
  let format = UIGraphicsImageRendererFormat()
  format.scale = 1
  format.opaque = true
  return UIGraphicsImageRenderer(size: target, format: format).image { _ in
    let fill = max(target.width / image.size.width, target.height / image.size.height)
    let drawn = CGSize(width: image.size.width * fill, height: image.size.height * fill)
    image.draw(in: CGRect(x: (target.width - drawn.width) / 2, y: (target.height - drawn.height) / 2, width: drawn.width, height: drawn.height))
  }
}

private func makeEntry(at date: Date, size: CGSize) -> MemoryEntry {
  let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
  guard status == .authorized || status == .limited else {
    return MemoryEntry(date: date, kind: .noAccess, image: nil, yearsAgo: 0, total: 0)
  }
  let assets = onThisDayAssets(for: date)
  guard !assets.isEmpty else {
    return MemoryEntry(date: date, kind: .empty, image: nil, yearsAgo: 0, total: 0)
  }
  // Rotate through the day's memories: a different photo every 3 hours.
  let hour = Calendar.current.component(.hour, from: date)
  let dayOfYear = Calendar.current.ordinality(of: .day, in: .year, for: date) ?? 0
  let start = (hour / 3 + dayOfYear) % assets.count
  for offset in 0..<min(assets.count, 6) {
    let asset = assets[(start + offset) % assets.count]
    if let image = loadImage(asset, fitting: size) {
      // Calendar years, not elapsed time: a photo from 18:00 two years ago is "2 years ago" all day.
      let years = gregorian.component(.year, from: date) - gregorian.component(.year, from: asset.creationDate ?? date)
      return MemoryEntry(date: date, kind: .memory, image: image, yearsAgo: max(1, years), total: assets.count)
    }
  }
  // Everything for today lives only in iCloud right now.
  return MemoryEntry(date: date, kind: .empty, image: nil, yearsAgo: 0, total: assets.count)
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> MemoryEntry {
    MemoryEntry(date: Date(), kind: .empty, image: nil, yearsAgo: 0, total: 0)
  }

  func getSnapshot(in context: Context, completion: @escaping (MemoryEntry) -> Void) {
    completion(makeEntry(at: Date(), size: context.displaySize))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<MemoryEntry>) -> Void) {
    let now = Date()
    let cal = Calendar.current
    let entry = makeEntry(at: now, size: context.displaySize)
    let nextRotation = cal.date(byAdding: .hour, value: 3, to: now) ?? now.addingTimeInterval(3 * 3600)
    let midnight = cal.startOfDay(for: cal.date(byAdding: .day, value: 1, to: now) ?? now).addingTimeInterval(60)
    completion(Timeline(entries: [entry], policy: .after(min(nextRotation, midnight))))
  }
}

// MARK: - Views

struct MemoryWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: MemoryEntry

  var body: some View {
    Group {
      switch entry.kind {
      case .memory:
        memory
      case .empty:
        message(title: L.noMemories, body: L.noMemoriesBody)
      case .noAccess:
        message(title: L.noAccess, body: L.noAccessBody)
      }
    }
    .widgetURL(deepLink)
  }

  private var memory: some View {
    ZStack(alignment: .bottomLeading) {
      if let image = entry.image {
        Image(uiImage: image).resizable().scaledToFill()
      }
      LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .center, endPoint: .bottom)
      VStack(alignment: .leading, spacing: 2) {
        Text(L.onThisDay.uppercased())
          .font(.system(size: 10, weight: .semibold))
          .tracking(1.2)
          .foregroundStyle(.white.opacity(0.85))
        Text(L.yearsAgo(entry.yearsAgo))
          .font(.system(size: family == .systemSmall ? 17 : 20, weight: .semibold))
          .foregroundStyle(.white)
        if entry.total > 1 && family != .systemSmall {
          Text(L.more(entry.total - 1))
            .font(.system(size: 11, weight: .medium))
            .foregroundStyle(.white.opacity(0.8))
        }
      }
      .padding(12)
    }
  }

  private func message(title: String, body: String) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      RoundedRectangle(cornerRadius: 4)
        .fill(Color("terracotta"))
        .frame(width: 14, height: 18)
        .rotationEffect(.degrees(-12))
      Spacer(minLength: 0)
      Text(L.onThisDay.uppercased())
        .font(.system(size: 10, weight: .semibold))
        .tracking(1.2)
        .foregroundStyle(Color("secondary"))
      Text(title)
        .font(.system(size: 16, weight: .semibold))
        .foregroundStyle(Color("ink"))
      Text(body)
        .font(.system(size: 12))
        .foregroundStyle(Color("secondary"))
        .lineLimit(3)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(14)
  }
}

struct OnThisDayWidget: Widget {
  let kind = "OnThisDayWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Provider()) { entry in
      MemoryWidgetView(entry: entry)
        .containerBackground(for: .widget) { Color("paper") }
    }
    .configurationDisplayName(L.onThisDay)
    .description(L.widgetDescription)
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}

@main
struct MemorySwipeWidgets: WidgetBundle {
  var body: some Widget {
    OnThisDayWidget()
  }
}
