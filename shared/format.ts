export function formatKoreanPrice(manwon: number): string {
  if (!Number.isFinite(manwon) || manwon <= 0) return '없음'
  const rounded = Math.round(manwon)
  const eok = Math.floor(rounded / 10000)
  const rest = rounded % 10000
  if (eok === 0) return `${rest.toLocaleString('ko-KR')}만원`
  if (rest === 0) return `${eok.toLocaleString('ko-KR')}억원`
  return `${eok.toLocaleString('ko-KR')}억 ${rest.toLocaleString('ko-KR')}만원`
}

export function formatArea(sqm?: number): string | null {
  if (typeof sqm !== 'number' || !Number.isFinite(sqm) || sqm <= 0) return null
  const pyeong = Math.round((sqm / 3.305785) * 10) / 10
  const sqmText = Number.isInteger(sqm) ? String(sqm) : sqm.toFixed(1)
  return `${sqmText}㎡ (약 ${pyeong}평)`
}

export function formatRelativeDate(iso: string): string {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  const diffMin = Math.floor((Date.now() - time) / 60000)
  if (diffMin < 1) return '방금 전'
  if (diffMin < 60) return `${diffMin}분 전`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}시간 전`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 14) return `${diffDay}일 전`
  const d = new Date(time)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}.${m}.${day}`
}
