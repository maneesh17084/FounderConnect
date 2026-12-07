// Search boxes: every word typed must start a word in the text, so "ai" finds "Sarvam AI" but not
// "Chennai", and "fintech bengaluru" needs both. The same rule as the backend's founder search.
const words = (s) => (s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []

export function matchesWords(text, query) {
  const terms = words(query)
  if (!terms.length) return true
  const hay = words(text)
  return terms.every((t) => hay.some((w) => w.startsWith(t)))
}
