'use strict'
// A deliberately narrow adapter for readTimes. The raw message and commitment
// evidence never change. Avoid assigning a period across two clock expressions.
function period(text) {
  const pattern = /\b(\d{1,2}):(\d\d)\s*(a\.m\.?|p\.m\.?|[ap]m|in the (?:morning|afternoon|evening))(?=$|[\s,.;!?])/ig
  const hits = [...text.matchAll(pattern)]
  if (!hits.length) return text
  const [whole, hour, minute, suffix] = hits[0]
  const rest = text.replace(whole, '')
  if (hits.length !== 1 || /\d\s*:\s*\d|\b(?:[ap]\.?m\.?|morning|afternoon|evening|noon|midnight)\b|(?:^|\D)\d{1,2}\s*[ap]\.?m\b/i.test(rest)) return null
  if (+hour < 1 || +hour > 12 || +minute > 59) return null
  const token = suffix.toLowerCase()
  if (+hour === 12 && token.startsWith('in the')) return null
  const am = token.startsWith('a') || token.endsWith('morning')
  return text.replace(whole, hour + ':' + minute + (am ? 'am' : 'pm'))
}
module.exports = {period}
