import SwiftUI
import WatchKit
import Combine

// Separate watchOS app source. No sync, background alarm, account or network.
@main
struct VoresKokWatchApp: App {
    var body: some Scene { WindowGroup { WatchKitchenView() } }
}
struct WatchKitchenView: View {
    @State private var timer: KitchenTimer?
    @State private var minutes = 5
    private let ticker = Timer.publish(every: 0.5, on: .main, in: .common).autoconnect()
    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                Text("Vores Kok").font(.headline)
                if let timer {
                    Text(String(format: "%d:%02d", timer.remaining / 60, timer.remaining % 60))
                        .font(.system(.title, design: .monospaced))
                        .accessibilityLabel("Resterende sekunder: \(timer.remaining)")
                    Text(timer.finished ? "Færdig" : timer.deadline == nil ? "Pauset" : "Kører")
                    Button(timer.deadline == nil ? "Fortsæt" : "Pause") {
                        self.timer?.toggle(now: .now)
                    }.disabled(timer.finished)
                    Button("Nulstil", role: .destructive) { self.timer = nil }
                } else {
                    Stepper("\(minutes) min.", value: $minutes, in: 1...120)
                    Button("Start") { timer = KitchenTimer(seconds: minutes * 60, now: .now) }
                }
                Text("Lokal timer · kun aktiv app. Ingen synkronisering eller garanteret baggrundsalarm.")
                    .font(.caption2).foregroundStyle(.secondary)
            }
        }
        .onReceive(ticker) { date in
            let wasFinished = timer?.finished ?? true
            timer?.tick(now: date)
            if !wasFinished && timer?.finished == true { WKInterfaceDevice.current().play(.notification) }
        }
    }
}
