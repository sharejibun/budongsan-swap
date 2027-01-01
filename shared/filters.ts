import { ANY_TYPE, type Listing, type ListingFilterQuery } from './types'

export function filterListings(listings: Listing[], query: ListingFilterQuery): Listing[] {
  const sido = query.sido?.trim()
  const haveType = query.haveType?.trim()
  const wantType = query.wantType?.trim()
  const cashOption = query.cashOption?.trim()
  const status = query.status?.trim()
  const keyword = query.q?.trim().toLowerCase()

  return listings.filter((item) => {
    if (sido && item.haveSido !== sido) return false
    if (haveType && item.haveType !== haveType) return false
    if (wantType) {
      const matchesWant = item.wantTypes.includes(wantType) || item.wantTypes.includes(ANY_TYPE)
      if (!matchesWant) return false
    }
    if (cashOption && item.cashOption !== cashOption) return false

    if (status === 'active_only') {
      if (item.status !== 'active') return false
    } else if (status === 'all') {
      // keep all statuses including expired
    } else if (status) {
      if (item.status !== status) return false
    } else {
      // default feed view hides auto-archived expired listings
      if (item.status === 'expired') return false
    }

    if (keyword) {
      const haystack = [
        item.haveSido,
        item.haveSigungu,
        item.haveDong,
        item.haveType,
        item.title,
        item.description,
        item.wantRegion,
        item.wantTypes.join(' '),
        item.wantNote,
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(keyword)) return false
    }
    return true
  })
}
