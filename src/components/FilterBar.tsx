import { RotateCcw, Search } from 'lucide-react'
import {
  ANY_TYPE,
  CASH_LABELS,
  PROPERTY_TYPES,
  SIDO_LIST,
  type ListingFilterQuery,
} from '../../shared/types'

interface FilterBarProps {
  query: ListingFilterQuery
  onChange: (next: ListingFilterQuery) => void
  onReset: () => void
}

export function FilterBar({ query, onChange, onReset }: FilterBarProps) {
  const hasActiveFilter = Boolean(
    query.sido || query.haveType || query.wantType || query.cashOption || query.status === 'active_only' || query.q,
  )

  return (
    <section
      aria-label="매물 검색 필터"
      className="rounded-2xl border border-line bg-white p-3.5 shadow-xs sm:p-4"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query.q ?? ''}
            onChange={(e) => onChange({ ...query, q: e.target.value })}
            placeholder="지역(동), 물건 키워드 검색"
            aria-label="키워드 검색"
            className="control pl-10 text-sm"
          />
        </div>

        <select
          value={query.sido ?? ''}
          onChange={(e) => onChange({ ...query, sido: e.target.value })}
          aria-label="보유 지역 시/도"
          className="control text-sm"
        >
          <option value="">보유 지역 (전체)</option>
          {SIDO_LIST.map((sido) => (
            <option key={sido} value={sido}>
              {sido}
            </option>
          ))}
        </select>

        <select
          value={query.haveType ?? ''}
          onChange={(e) => onChange({ ...query, haveType: e.target.value })}
          aria-label="보유 물건 유형"
          className="control text-sm"
        >
          <option value="">보유 유형 (전체)</option>
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>

        <select
          value={query.wantType ?? ''}
          onChange={(e) => onChange({ ...query, wantType: e.target.value })}
          aria-label="희망 물건 유형"
          className="control text-sm"
        >
          <option value="">희망 유형 (전체)</option>
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
          <option value={ANY_TYPE}>{ANY_TYPE}</option>
        </select>

        <select
          value={query.cashOption ?? ''}
          onChange={(e) => onChange({ ...query, cashOption: e.target.value })}
          aria-label="추금 조건"
          className="control text-sm"
        >
          <option value="">추금 조건 (전체)</option>
          {Object.entries(CASH_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-700 select-none">
            <input
              type="checkbox"
              checked={query.status === 'active_only'}
              onChange={(e) =>
                onChange({ ...query, status: e.target.checked ? 'active_only' : '' })
              }
              className="h-4 w-4 rounded border-line accent-have-700"
            />
            거래중 매물만 보기
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-500 select-none">
            <input
              type="checkbox"
              checked={query.status === 'all'}
              onChange={(e) =>
                onChange({ ...query, status: e.target.checked ? 'all' : '' })
              }
              className="h-4 w-4 rounded border-line accent-ink-700"
            />
            기간만료 매물 포함
          </label>
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-ink-500 hover:bg-ink-50 hover:text-ink-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            필터 초기화
          </button>
        )}
      </div>
    </section>
  )
}
