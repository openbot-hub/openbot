import AppKit

func report(_ event: String) { FileHandle.standardOutput.write(Data((event + "\n").utf8)) }

final class Receiver: NSObject, NSMenuDelegate, NSMenuItemValidation {
    @objc func picked(_ sender: NSMenuItem) {
        report("picked \(sender.title)")
        if sender.title == "Long Export" { Thread.sleep(forTimeInterval: 0.6) }
    }
    func validateMenuItem(_ item: NSMenuItem) -> Bool { item.title != "Rotate Left" }
    func menuNeedsUpdate(_ menu: NSMenu) {
        report("read \(menu.title)")
        if menu.title == "Slow" { Thread.sleep(forTimeInterval: 1) }
        if menu.title == "Insert", menu.items.isEmpty { add("Page Break", to: menu) }
    }
}

let receiver = Receiver()
let app = NSApplication.shared
let bar = NSMenu()

func add(_ title: String, to menu: NSMenu) {
    menu.addItem(withTitle: title, action: #selector(Receiver.picked(_:)), keyEquivalent: "").target = receiver
}

func submenu(_ title: String, in parent: NSMenu) -> NSMenu {
    let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
    let menu = NSMenu(title: title)
    menu.delegate = receiver
    item.submenu = menu
    parent.addItem(item)
    return menu
}

app.setActivationPolicy(.prohibited)
_ = submenu("Target", in: bar)
let file = submenu("File", in: bar)
add("Export as PDF…", to: file)
file.addItem(.separator())
add("Rotate Left", to: file)
add("Long Export", to: file)
add("Page Setup", to: submenu("Share", in: file))
if CommandLine.arguments.contains("--slow") { add("Slow Command", to: submenu("Slow", in: bar)) }
let copies = submenu("Format", in: bar)
add("Bigger", to: copies)
add("Outline", to: copies)
let insert = submenu("Insert", in: bar)
let view = submenu("View", in: bar)
add("Outline", to: view)
let long = submenu("Bookmarks", in: bar)
for index in 1...100 { add("Bookmark \(index)", to: long) }
app.mainMenu = bar

let window = NSWindow(
    contentRect: NSRect(x: 0, y: 0, width: 240, height: 120), styleMask: [.titled], backing: .buffered, defer: false)
window.title = "Glide menu test"
window.orderBack(nil)
DispatchQueue.global().async {
    _ = readLine()
    exit(0)
}
DispatchQueue.main.async { report("ready") }
app.run()
