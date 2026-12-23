import AppKit

func report(_ event: String) {
    FileHandle.standardOutput.write(Data((event + "\n").utf8))
}

final class PointerCheck {
    private let start = CGEvent(source: nil)!.location
    private let moves = CGEventSource.counterForEventType(.hidSystemState, eventType: .mouseMoved)
    private let drags = CGEventSource.counterForEventType(.hidSystemState, eventType: .leftMouseDragged)
    private var samples = 0
    private var distance: CGFloat = 0
    private var largestStep: CGFloat = 0
    private var last = CGEvent(source: nil)!.location
    private var matches = 0
    private var timer: Timer?

    func begin() {
        let tick = Timer(timeInterval: 0.004, repeats: true) { [weak self] _ in
            self?.sample()
        }
        timer = tick
        RunLoop.main.add(tick, forMode: .common)
    }

    func sample(_ event: NSEvent? = nil) {
        let point = CGEvent(source: nil)!.location
        if let location = event?.cgEvent?.location,
           hypot(point.x - location.x, point.y - location.y) < 2 { matches += 1 }
        distance = max(distance, hypot(point.x - start.x, point.y - start.y))
        largestStep = max(largestStep, hypot(point.x - last.x, point.y - last.y))
        last = point
        samples += 1
    }

    func finish() {
        timer?.invalidate()
        sample()
        let moveCount = CGEventSource.counterForEventType(.hidSystemState, eventType: .mouseMoved) &- moves
        let dragCount = CGEventSource.counterForEventType(.hidSystemState, eventType: .leftMouseDragged) &- drags
        report("pointer \(samples) \(Int(ceil(distance))) \(Int(ceil(largestStep))) \(moveCount) \(dragCount) \(matches)")
    }
}

var pointerCheck: PointerCheck?

if CommandLine.arguments.contains("--pointer-only") {
    let check = PointerCheck()
    guard readLine() == "pointer begin" else { exit(1) }
    check.begin()
    report("sampling")
    DispatchQueue.global().async {
        guard readLine() == "pointer end" else { exit(1) }
        DispatchQueue.main.async {
            check.finish()
            exit(0)
        }
    }
    RunLoop.main.run()
    exit(1)
}

final class Pad: NSView {
    override func mouseDown(with event: NSEvent) { pointerCheck?.sample(event) }
    override func mouseDragged(with event: NSEvent) {
        pointerCheck?.sample(event)
        report("drag")
    }
    override func mouseUp(with event: NSEvent) { pointerCheck?.sample(event) }
    override func scrollWheel(with event: NSEvent) {
        pointerCheck?.sample(event)
        report("scroll")
    }
}

final class Receiver: NSObject, NSTextFieldDelegate, NSWindowDelegate {
    @objc func clicked(_ sender: Any) {
        if form {
            button.isEnabled = false
            field.isHidden = false
            stock.isHidden = false
        }
        report("click")
    }
    @objc func pressed(_ sender: NSButton) { report("pressed \(sender.tag)") }
    @objc func picked(_ sender: Any) { report("menu") }
    func controlTextDidChange(_ notification: Notification) {
        guard let field = notification.object as? NSTextField else { return }
        if field.stringValue == "Sky" { report("text") }
        if field.stringValue == "Skya" { report("key") }
    }
    func windowDidResize(_ notification: Notification) { report("frame") }
    func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let receiver = Receiver()
let menu = NSMenu()
let appItem = NSMenuItem()
appItem.submenu = NSMenu(title: "Receiver")
menu.addItem(appItem)
let actions = NSMenu(title: "Drawing")
let drawItem = NSMenuItem()
drawItem.submenu = actions
menu.addItem(drawItem)
actions.addItem(withTitle: "Add mark", action: #selector(Receiver.picked(_:)), keyEquivalent: "").target = receiver
app.mainMenu = menu
let frame = NSRect(x: 0, y: 0, width: 580, height: 332)
let window = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
window.title = "Glide test \(ProcessInfo.processInfo.processIdentifier)"
window.animationBehavior = .none
window.isRestorable = false
window.isReleasedWhenClosed = false
let view = NSView(frame: frame)
let localCommands = CommandLine.arguments.contains("--local")
let trackedInput = CommandLine.arguments.contains("--tracked-input")
let form = CommandLine.arguments.contains("--form")
if localCommands {
    NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
        guard event.window === window else { return event }
        let modifiers = event.modifierFlags.intersection([.command, .control, .option, .shift])
        switch (event.keyCode, modifiers) {
        case (48, []): report("tab")
        case (48, [.shift]): report("backtab")
        case (124, []): report("right")
        case (121, []): report("pagedown")
        case (48, [.control]): report("next")
        case (48, [.control, .shift]): report("previous")
        case (24, [.command]): report("in")
        case (27, [.command]): report("out")
        case (29, [.command]): report("reset")
        case (6, [.command]): report("undo")
        default: report("unexpected")
        }
        return nil
    }
}
let button = NSButton(title: localCommands ? "Search" : "Add circle", target: receiver, action: #selector(Receiver.clicked(_:)))
button.frame = NSRect(x: 24, y: 242, width: 170, height: 50)
view.addSubview(button)
let field = NSTextField(frame: NSRect(x: 210, y: 250, width: 340, height: 32))
field.placeholderString = "Caption"
field.delegate = receiver
view.addSubview(field)
final class ScrollDocument: NSView {
    override var isFlipped: Bool { true }
}

let pad = Pad(frame: NSRect(x: 24, y: 24, width: 532, height: 190))
pad.wantsLayer = true
pad.layer?.backgroundColor = NSColor.controlBackgroundColor.cgColor
pad.layer?.cornerRadius = 12
view.addSubview(pad)
let stock = NSTextField(labelWithString: "")
let inventory = Array(zip(["Lyon", "Oslo", "Bern"].shuffled(), [18, 63, 27])).shuffled()
let mostUnits = inventory.max { $0.1 < $1.1 }!.0
if form {
    button.title = "Show stock"
    field.placeholderString = "City"
    field.isHidden = true
    stock.stringValue = (["Units in stock"] + inventory.map { "\($0.0)     \($0.1)" }).joined(separator: "\n")
    stock.font = .monospacedSystemFont(ofSize: 24, weight: .medium)
    stock.frame = NSRect(x: 24, y: 12, width: 440, height: 160)
    stock.isHidden = true
    pad.addSubview(stock)
}
window.contentView = view
if localCommands {
    field.frame.size.width = 160
    field.isHidden = CommandLine.arguments.contains("--navigation")
    let preview = NSButton(title: "Preview", target: receiver, action: #selector(Receiver.pressed(_:)))
    preview.frame = NSRect(x: 380, y: 242, width: 170, height: 50)
    preview.tag = 1
    view.addSubview(preview)
    let scroll = NSScrollView(frame: pad.bounds)
    scroll.documentView = ScrollDocument(frame: NSRect(x: 0, y: 0, width: 8000, height: 8000))
    pad.addSubview(scroll)
    let clip = scroll.contentView
    clip.scroll(to: NSPoint(x: 4000, y: 4000))
    var previous = clip.bounds.origin
    clip.postsBoundsChangedNotifications = true
    NotificationCenter.default.addObserver(forName: NSView.boundsDidChangeNotification, object: clip, queue: .main) { _ in
        let now = clip.bounds.origin
        if now.y != previous.y { report(now.y > previous.y ? "scroll" : "scrollUp") }
        if now.x != previous.x { report(now.x > previous.x ? "scrollRight" : "scrollLeft") }
        previous = now
    }
}
if CommandLine.arguments.contains("--queue") {
    window.level = .modalPanel
}
if let area = NSScreen.main?.visibleFrame {
    window.setFrameOrigin(NSPoint(x: area.maxX - frame.width - 18, y: area.minY + 18))
}
window.makeKeyAndOrderFront(nil)
window.delegate = receiver
app.activate(ignoringOtherApps: true)

func capture() {
    let slab = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
    view.cacheDisplay(in: view.bounds, to: slab)
    let image = NSImage(size: window.frame.size)
    image.lockFocus()
    NSColor.windowBackgroundColor.setFill()
    NSRect(origin: .zero, size: image.size).fill()
    slab.draw(in: view.bounds)
    image.unlockFocus()
    let file = URL(fileURLWithPath: CommandLine.arguments[1])
    if trackedInput {
        let w = Int(image.size.width)
        let h = Int(image.size.height)
        let format = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        let pixels = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                               bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: format)!
        pixels.draw(image.cgImage(forProposedRect: nil, context: nil, hints: nil)!,
                    in: NSRect(origin: .zero, size: image.size))
        try! Data(bytes: pixels.data!, count: w * h * 4).write(to: file.appendingPathExtension("bgra"), options: .atomic)
        return
    }
    let jpg = NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(using: .jpeg, properties: [.compressionFactor: 0.94])!
    try! jpg.write(to: file)
    if CommandLine.arguments.contains("--observe") {
        let w = Int(image.size.width)
        let h = Int(image.size.height)
        let pixels = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8,
                               bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
                               bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        pixels.draw(NSBitmapImageRep(data: jpg)!.cgImage!, in: NSRect(origin: .zero, size: image.size))
        try! Data(bytes: pixels.data!, count: w * h * 4).write(to: file.appendingPathExtension("rgbx"))
    }
}

final class SearchButton: NSButton {
    override func draw(_ dirtyRect: NSRect) {
        NSColor(calibratedWhite: 0.12, alpha: 1).setFill()
        bounds.fill()
        NSColor(calibratedRed: 0.02, green: 0.41, blue: 0.88, alpha: 1).setFill()
        bounds.insetBy(dx: 4, dy: 4).fill()
        let text = NSAttributedString(string: title, attributes: [
            .font: NSFont.systemFont(ofSize: 13, weight: .semibold),
            .foregroundColor: NSColor.white
        ])
        text.draw(at: NSPoint(x: 10, y: floor((bounds.height - text.size().height) / 2)))
    }
}

let searchButtons: [SearchButton] = trackedInput ? (0..<2).map { _ in
    let item = SearchButton(frame: NSRect(x: 0, y: 0, width: 124, height: 44))
    item.title = "Search"
    item.isBordered = false
    item.focusRingType = .none
    item.target = receiver
    item.action = #selector(Receiver.pressed(_:))
    return item
} : []

func moveSearch(_ seed: Int) {
    if searchButtons[0].superview == nil {
        for item in view.subviews { item.removeFromSuperview() }
    }
    for (index, item) in searchButtons.enumerated() {
        if seed == 998 || (index == 1 && seed != 999) {
            item.removeFromSuperview()
            continue
        }
        if item.superview == nil { view.addSubview(item) }
        let slot = (seed + index) % 9
        item.setFrameOrigin(NSPoint(x: 44 + 180 * (slot % 3), y: 32 + 108 * ((slot * 2 + slot / 3) % 3)))
        item.tag = seed + index
        item.needsDisplay = true
    }
    window.displayIfNeeded()
    let box = searchButtons[0].frame
    report("shown \(seed)")
    capture()
    report("search \(seed) \(Int(box.midX)) \(Int(window.frame.height - box.midY))")
}

let names = ["Atlas", "Birch", "Coral", "Dune", "Elm", "Frost", "Grove", "Hill", "Iris"]
let ticket = NSTextField(labelWithString: "")
let choices = names.enumerated().map { index, name in
    let item = NSButton(title: name, target: receiver, action: #selector(Receiver.pressed(_:)))
    item.tag = index
    return item
}
func layout(_ seed: Int) {
    if ticket.superview == nil {
        for item in view.subviews { item.removeFromSuperview() }
        ticket.font = .monospacedDigitSystemFont(ofSize: 20, weight: .medium)
        ticket.frame = NSRect(x: 24, y: 272, width: 520, height: 28)
        view.addSubview(ticket)
        for item in choices { view.addSubview(item) }
    }
    ticket.stringValue = "Ticket   \(1000 + (seed * 2179 + 1251) % 9000)"
    for (index, item) in choices.enumerated() {
        let slot = (index * 5 + seed * 2) % choices.count
        item.frame = NSRect(x: 20 + 183 * (slot % 3), y: 23 + 82 * (slot / 3), width: 170, height: 50)
    }
    window.displayIfNeeded()
    capture()
    report("ready \(seed)")
}

DispatchQueue.main.async {
    capture()
    let controls = [button, field, pad]
    let points = controls.flatMap { control in
        let box = control.convert(control.bounds, to: nil)
        return [Int(box.midX), Int(window.frame.height - box.midY)]
    }
    report(([window.windowNumber] + points).map(String.init).joined(separator: " "))
}
FileHandle.standardInput.readabilityHandler = { file in
    let data = file.availableData
    let command = String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    if data.isEmpty {
        DispatchQueue.main.async { NSApp.terminate(nil) }
    } else if command == "pointer begin" {
        DispatchQueue.main.async {
            pointerCheck = PointerCheck()
            pointerCheck?.begin()
            report("sampling")
        }
    } else if command == "pointer end" {
        DispatchQueue.main.async {
            pointerCheck?.finish()
            pointerCheck = nil
        }
    } else if form && command == "capture" {
        DispatchQueue.main.async {
            window.displayIfNeeded()
            capture()
            let status = stock.isHidden ? "hidden" : field.stringValue == mostUnits ? "correct" : field.stringValue.isEmpty ? "empty" : "incorrect"
            report("capture \(status) \(mostUnits)")
        }
    } else if let seed = Int(command),
              seed >= 0, seed < 1000 {
        DispatchQueue.main.async {
            if trackedInput { moveSearch(seed) }
            else { layout(seed) }
        }
    }
}
app.run()
