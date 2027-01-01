import { formatKoreanPrice } from './format'
import { ANY_TYPE, SIDO_LABELS, isKeyOf, type Listing, type MatchCandidate } from './types'

export const MATCH_THRESHOLD = 55

const CAPITAL_SIDOS = new Set(['서울', '경기', '인천'])

function matchesRegion(wantRegionRaw: string, target: Listing): boolean {
  const want = wantRegionRaw.trim().toLowerCase()
  if (!want) return false
  if (want.includes('전국') || want.includes('무관') || want.includes('어디나')) {
    return true
  }
  if (want.includes('수도권') && CAPITAL_SIDOS.has(target.haveSido)) {
    return true
  }

  const fullSido = isKeyOf(SIDO_LABELS, target.haveSido) ? SIDO_LABELS[target.haveSido].toLowerCase() : ''
  const targetTokens = [
    target.haveSido.toLowerCase(),
    fullSido,
    target.haveSigungu.toLowerCase(),
    target.haveDong.toLowerCase(),
  ].filter(Boolean)

  for (const token of targetTokens) {
    if (want.includes(token)) return true
  }

  const wantTokens = want
    .split(/[\s,·/|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)

  for (const w of wantTokens) {
    for (const targetToken of targetTokens) {
      if (targetToken.includes(w) || w.includes(targetToken)) {
        return true
      }
    }
  }

  return false
}

function matchesType(wantTypes: string[], haveType: string): boolean {
  return wantTypes.includes(ANY_TYPE) || wantTypes.includes(haveType)
}

function scoreCashCompatibility(source: Listing, candidate: Listing): { score: number; reason: string | null } {
  const diff = candidate.havePriceManwon - source.havePriceManwon
  const avg = (source.havePriceManwon + candidate.havePriceManwon) / 2
  const nearThreshold = Math.max(3000, avg * 0.1)

  if (Math.abs(diff) <= nearThreshold) {
    return { score: 20, reason: '동가 근접 교환' }
  }

  if (diff > 0) {
    // candidate is more expensive -> source needs to pay cash, candidate wants to receive
    const sourceLimitOk =
      typeof source.cashLimitManwon === 'number' && source.cashLimitManwon > 0
        ? diff <= source.cashLimitManwon * 1.2
        : true
    const sourceCanPay =
      (source.cashOption === 'can_pay' || source.cashOption === 'negotiable') && sourceLimitOk
    const candidateWantsReceive =
      candidate.cashOption === 'want_receive' || candidate.cashOption === 'negotiable'

    if (sourceCanPay && candidateWantsReceive) {
      return { score: 18, reason: '추금·가격 조건 일치' }
    }
    if (sourceCanPay || candidateWantsReceive) {
      return { score: 10, reason: '차액 협의 여지 있음' }
    }
    return { score: 0, reason: null }
  }

  // diff < 0: source is more expensive -> source wants to receive cash, candidate needs to pay
  const absDiff = Math.abs(diff)
  const candidateLimitOk =
    typeof candidate.cashLimitManwon === 'number' && candidate.cashLimitManwon > 0
      ? absDiff <= candidate.cashLimitManwon * 1.2
      : true
  const sourceWantsReceive =
    source.cashOption === 'want_receive' || source.cashOption === 'negotiable'
  const candidateCanPay =
    (candidate.cashOption === 'can_pay' || candidate.cashOption === 'negotiable') && candidateLimitOk

  if (sourceWantsReceive && candidateCanPay) {
    return { score: 18, reason: '추금·가격 조건 일치' }
  }
  if (sourceWantsReceive || candidateCanPay) {
    return { score: 10, reason: '차액 협의 여지 있음' }
  }
  return { score: 0, reason: null }
}

export function scoreExchangePair(source: Listing, candidate: Listing): MatchCandidate | null {
  if (source.id === candidate.id) return null
  if (source.isSample || candidate.isSample) return null
  if (source.status === 'completed' || source.status === 'expired') return null
  if (candidate.status === 'completed' || candidate.status === 'expired') return null

  let aToB = 0
  if (matchesRegion(source.wantRegion, candidate)) aToB += 20
  if (matchesType(source.wantTypes, candidate.haveType)) aToB += 20

  let bToA = 0
  if (matchesRegion(candidate.wantRegion, source)) bToA += 20
  if (matchesType(candidate.wantTypes, source.haveType)) bToA += 20

  if (aToB < 20 || bToA < 20) {
    return null
  }

  const cash = scoreCashCompatibility(source, candidate)
  const score = aToB + bToA + cash.score
  if (score < MATCH_THRESHOLD) {
    return null
  }

  const reasons: string[] = []
  if (bToA >= 40) {
    reasons.push('내 물건이 상대 희망 지역·유형과 일치')
  } else {
    reasons.push('내 물건이 상대 희망 조건에 부합')
  }
  if (aToB >= 40) {
    reasons.push('상대 물건이 내 희망 지역·유형과 일치')
  } else {
    reasons.push('상대 물건이 내 희망 조건에 부합')
  }
  if (cash.reason) {
    reasons.push(cash.reason)
  }

  return {
    listingId: candidate.id,
    title: candidate.title,
    haveSummary: `${candidate.haveSido} ${candidate.haveSigungu} ${candidate.haveDong} · ${candidate.haveType} (${formatKoreanPrice(candidate.havePriceManwon)})`,
    wantSummary: `${candidate.wantRegion} · ${candidate.wantTypes.join(', ')}`,
    havePriceManwon: candidate.havePriceManwon,
    cashOption: candidate.cashOption,
    score,
    priceDiffManwon: candidate.havePriceManwon - source.havePriceManwon,
    reasons,
  }
}

export function findMatchesForListing(
  target: Listing,
  allListings: Listing[],
  limit = 5,
): MatchCandidate[] {
  const candidates: MatchCandidate[] = []
  for (const item of allListings) {
    const match = scoreExchangePair(target, item)
    if (match) candidates.push(match)
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return Math.abs(a.priceDiffManwon) - Math.abs(b.priceDiffManwon)
  })

  return candidates.slice(0, limit)
}
