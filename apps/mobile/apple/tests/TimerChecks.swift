import Foundation

@main
struct TimerChecks {
    static func main() {
        let start = Date(timeIntervalSince1970: 1000)
        precondition(KitchenTimer(seconds: 0, now: start) == nil)
        precondition(KitchenTimer(seconds: 172801, now: start) == nil)
        var timer = KitchenTimer(seconds: 60, now: start)!
        timer.tick(now: start.addingTimeInterval(10))
        precondition(timer.remaining == 50)
        timer.toggle(now: start.addingTimeInterval(10))
        precondition(timer.deadline == nil)
        timer.tick(now: start.addingTimeInterval(100))
        precondition(timer.remaining == 50)
        timer.toggle(now: start.addingTimeInterval(100))
        timer.tick(now: start.addingTimeInterval(149))
        precondition(timer.remaining == 1)
        timer.tick(now: start.addingTimeInterval(150))
        precondition(timer.finished && timer.deadline == nil)
        timer.toggle(now: start.addingTimeInterval(160))
        precondition(timer.finished && timer.deadline == nil)
        print("KitchenTimer checks passed")
    }
}
