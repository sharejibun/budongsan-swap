import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, PhoneCall, Plus, RefreshCw, ShieldCheck, Wrench } from 'lucide-react'
import { filterListings } from '../shared/filters'
import type { Listing, ListingFilterQuery, MatchCandidate } from '../shared/types'
import { AdminConsoleModal } from './components/AdminConsoleModal'
import { CreateListingModal } from './components/CreateListingModal'
import { FilterBar } from './components/FilterBar'
import { ListingCard } from './components/ListingCard'
import { ListingDetailModal } from './components/ListingDetailModal'
import { useToast } from './components/Toast'
import { fetchListings } from './lib/api'
import { SAMPLE_LISTINGS } from './lib/samples'

const INITIAL_QUERY: ListingFilterQuery = {
  sido: '',
  haveType: '',
  wantType: '',
  cashOption: '',
  status: '',
  q: '',
}

export default function App() {
  const { showToast } = useToast()
  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState<ListingFilterQuery>(INITIAL_QUERY)
  const [selected, setSelected] = useState<Listing | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const items = await fetchListings('all')
      setListings(items)

      const params = new URLSearchParams(window.location.search)
      const itemParam = params.get('item')
      if (itemParam) {
        const match = items.find((item) => item.id === itemParam)
        if (match) setSelected(match)
      }
      if (params.get('admin') === '1') {
        setAdminOpen(true)
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '매물을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const openDetail = (listing: Listing) => {
    setSelected(listing)
    if (!listing.isSample) {
      const url = new URL(window.location.href)
      url.searchParams.set('item', listing.id)
      window.history.replaceState({}, '', url.toString())
    }
  }

  const closeDetail = () => {
    setSelected(null)
    const url = new URL(window.location.href)
    if (url.searchParams.has('item')) {
      url.searchParams.delete('item')
      window.history.replaceState({}, '', url.toString())
    }
  }

  const visibleCount = useMemo(
    () => listings.filter((item) => item.status !== 'expired').length,
    [listings],
  )
  const filteredListings = useMemo(() => filterListings(listings, query), [listings, query])

  const handleCreated = (created: Listing, autoMatches: MatchCandidate[]) => {
    setListings((prev) => [created, ...prev])
    setCreateOpen(false)
    openDetail(created)
    if (autoMatches.length > 0) {
      showToast(`등록 완료! 양방향 추천 교환 매물 ${autoMatches.length}건을 찾았습니다.`)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink-900">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-have-400">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-ink-900 sm:text-lg">
                  부동산 교환 채널
                </h1>
                <span className="rounded-full bg-ink-50 px-2.5 py-0.5 text-xs font-bold text-ink-700">
                  {visibleCount}건
                </span>
              </div>
              <p className="hidden text-xs text-ink-500 sm:block">
                보유↔희망 자동 매칭 · 상세주소 비공개 · 30일 자동 만료 관리
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-primary px-3.5 py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            교환 매물 올리기
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-xs text-ink-700">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-have-700">
              <ShieldCheck className="h-4 w-4" />
              읍/면/동까지만 공개 (상세주소 자동 차단)
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-800">
              <PhoneCall className="h-4 w-4 text-want-700" />
              연락처 필수 검증 등록
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1 font-semibold text-ink-500 hover:text-ink-900"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>

        <FilterBar
          query={query}
          onChange={setQuery}
          onReset={() => setQuery(INITIAL_QUERY)}
        />

        {loadError && (
          <div className="rounded-2xl border border-danger/30 bg-white p-4 text-sm text-danger">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 animate-pulse rounded-2xl border border-line bg-white p-4" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-white p-6 text-center">
              <h2 className="text-lg font-extrabold text-ink-900">첫 번째 교환 매물을 올려보세요</h2>
              <p className="mt-1 text-sm text-ink-500">
                로그인 없이 보유 물건, 희망 조건, 사진(1~3장), 연락처만 입력하면 바로 등록되고 추천 매물이 자동 매칭됩니다.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="btn-primary mt-4"
              >
                <Plus className="h-4 w-4" />
                첫 매물 등록하기
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-ink-700">예시 매물 미리보기 (샘플 2건)</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {SAMPLE_LISTINGS.map((item) => (
                  <ListingCard key={item.id} listing={item} onSelect={openDetail} />
                ))}
              </div>
            </div>
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center">
            <p className="text-base font-bold text-ink-800">조건에 맞는 교환 매물이 없습니다.</p>
            <button
              type="button"
              onClick={() => setQuery(INITIAL_QUERY)}
              className="btn-quiet mt-3 text-sm"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredListings.map((item) => (
              <ListingCard key={item.id} listing={item} onSelect={openDetail} />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-line bg-white/80 py-4 text-xs text-ink-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>부동산 교환 채널 · 상세주소 비공개 · 30일 미갱신 매물 자동 만료</span>
          <button
            type="button"
            onClick={() => setAdminOpen(true)}
            className="inline-flex items-center gap-1 font-semibold text-ink-500 hover:text-ink-900"
          >
            <Wrench className="h-3.5 w-3.5" />
            운영자 자동화 콘솔
          </button>
        </div>
      </footer>

      {selected && (
        <ListingDetailModal
          listing={selected}
          allListings={listings}
          onClose={closeDetail}
          onSelectListing={openDetail}
          onUpdated={(updated) => {
            setListings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
            setSelected(updated)
          }}
          onDeleted={(id) => {
            setListings((prev) => prev.filter((item) => item.id !== id))
            closeDetail()
          }}
        />
      )}

      {createOpen && (
        <CreateListingModal
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {adminOpen && (
        <AdminConsoleModal
          onClose={() => setAdminOpen(false)}
          onListingsChanged={() => void loadAll()}
        />
      )}
    </div>
  )
}
