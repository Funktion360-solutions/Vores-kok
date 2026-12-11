import Foundation

/// Local watch timer. No identifiers or private kitchen data.
struct KitchenTimer: Equatable {
    let duration: Int
    private(set) var remaining: Int
    private(set) var deadline: Date?
    init?(seconds: Int, now: Date) {
        guard (1...172800).contains(seconds), now.timeIntervalSince1970.isFinite else { return nil }
        duration = seconds
        remaining = seconds
        deadline = now.addingTimeInterval(Double(seconds))
    }
    var finished: Bool { remaining == 0 }
    mutating func tick(now: Date) {
        guard let deadline, !finished, now.timeIntervalSince1970.isFinite else { return }
        let seconds = max(0, min(Double(remaining), ceil(deadline.timeIntervalSince(now))))
        remaining = Int(seconds)
        if finished { self.deadline = nil }
    }
    mutating func toggle(now: Date) {
        guard now.timeIntervalSince1970.isFinite else { return }
        tick(now: now)
        guard !finished else { return }
        deadline = deadline == nil ? now.addingTimeInterval(Double(remaining)) : nil
    }
}
