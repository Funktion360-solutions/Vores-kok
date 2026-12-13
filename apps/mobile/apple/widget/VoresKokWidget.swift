import SwiftUI
import WidgetKit

// Standalone WidgetKit extension source. No network, App Group or private data.
struct KitchenEntry: TimelineEntry { let date: Date }
struct KitchenProvider: TimelineProvider {
    func placeholder(in context: Context) -> KitchenEntry { KitchenEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (KitchenEntry) -> Void) { completion(KitchenEntry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<KitchenEntry>) -> Void) {
        completion(Timeline(entries: [KitchenEntry(date: .now)], policy: .never))
    }
}
struct KitchenWidgetView: View {
    let entry: KitchenEntry
    @Environment(\.widgetFamily) private var family
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if family == .systemMedium {
                Text("Vores Kok").font(.headline)
                HStack {
                    Link(destination: URL(string: "voreskok://shortcut/plan")!) {
                        Label("Madplan", systemImage: "calendar").font(.subheadline)
                    }
                    Spacer()
                    Link(destination: URL(string: "voreskok://shortcut/shopping")!) {
                        Label("Indkøb", systemImage: "cart").font(.subheadline)
                    }
                }
            } else {
                Image(systemName: "fork.knife").font(.title2)
                Text("Vores Kok").font(.headline)
                Text("Åbn madplan").font(.caption)
            }
        }
        .containerBackground(for: .widget) { Color(red: 0.98, green: 0.96, blue: 0.93) }
        .foregroundStyle(Color(red: 0.25, green: 0.32, blue: 0.20))
        .widgetURL(URL(string: "voreskok://shortcut/plan")!)
    }
}
@main
struct VoresKokWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VoresKokNavigation", provider: KitchenProvider()) { entry in
            KitchenWidgetView(entry: entry)
        }
        .configurationDisplayName("Vores Kok")
        .description("Genvej til dit køkken. Ingen private oplysninger vises.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
