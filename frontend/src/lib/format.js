export function fmtDuration(seconds) {
  if (!seconds && seconds !== 0) return '—'
  const total = Math.round(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function fmtDate(epoch) {
  if (!epoch) return '—'
  return new Date(epoch * 1000).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function fmtDateTime(epoch) {
  if (!epoch) return '—'
  return new Date(epoch * 1000).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function fmtRelative(epoch) {
  if (!epoch) return '—'
  const diff = Date.now() / 1000 - epoch
  const day = 86400
  if (diff < 3600) return 'gerade eben'
  if (diff < day) return `vor ${Math.round(diff / 3600)} h`
  if (diff < day * 30) return `vor ${Math.round(diff / day)} T`
  if (diff < day * 365) return `vor ${Math.round(diff / (day * 30))} Mon.`
  return `vor ${Math.round(diff / (day * 365))} J.`
}

export function fmtInt(value) {
  if (value === null || value === undefined) return '—'
  return Math.round(value).toLocaleString('de-DE')
}

export function fmtDecimal(value, digits = 1) {
  if (value === null || value === undefined) return '—'
  return Number(value).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function fmtPct(value) {
  if (value === null || value === undefined) return '—'
  return `${fmtDecimal(value, 1)} %`
}

export function rankTier(badge) {
  if (!badge) return null
  const tier = Math.min(11, Math.floor((badge - 1) / 6))
  const subrank = ((badge - 1) % 6) + 1
  return { tier, subrank }
}
