import Foundation

private let wordStartTolerance: TimeInterval = 0.05

struct SpeechWord {
  let location: Int
  let start: TimeInterval
  let end: TimeInterval
}

struct SpeechPhrases {
  private var open = ""
  private var closedLetters = ""
  private var closedUntil: TimeInterval = 0

  mutating func hear(_ text: String) {
    open = text
  }

  mutating func close(_ text: String, words: [SpeechWord]) -> String {
    let phrase = text.isEmpty ? open : unclosedText(text, words: words)
    open = ""
    closedLetters += letters(phrase)
    closedUntil = max(closedUntil, words.last?.end ?? 0)
    return phrase
  }

  private func unclosedText(_ text: String, words: [SpeechWord]) -> String {
    let mayRepeat = !closedLetters.isEmpty && (open.isEmpty || letters(text).hasPrefix(closedLetters))
    guard mayRepeat else { return text }
    if open.isEmpty, closedUntil == 0 { return "" }
    guard let word = words.first(where: { $0.start >= closedUntil - wordStartTolerance }) else { return "" }
    return (text as NSString).substring(from: word.location)
  }

  private func letters(_ text: String) -> String {
    text.lowercased().filter { $0.isLetter || $0.isNumber }
  }
}
