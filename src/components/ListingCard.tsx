import { ArrowUpDown, Building2, House, MapPin, Store, Trees } from 'lucide-react'
import { formatArea, formatKoreanPrice, formatRelativeDate } from '../../shared/format'
import {
  CASH_LABELS,
  SELLER_LABELS,
  STATUS_LABELS,
  type Listing,
  type PropertyType,
} from '../../shared/types'

interface ListingCardProps {
  listing: Listing
  onSelect: (listing: Listing) => void
}

function getPropertyIcon(type: PropertyType) {
  switch (type) {
    case '상가/건물':
      return Store
    case '토지/전원주택':
      return Trees
    case '단독/다가구':
      return House
    default:
      return Building2
  }
}

export function ListingCard({ listing, onSelect }: ListingCardProps) {
  const Icon = getPropertyIcon(listing.haveType)
  const firstImage = listing.imageIds[0]
  const areaText = formatArea(listing.haveAreaSqm)

  const statusTone =
    listing.status === 'active'
      ? 'bg-have-50 text-have-700 border-have-200'
      : listing.status === 'negotiating'
        ? 'bg-want-50 text-want-700 border-want-200'
        : 'bg-ink-50 text-ink-500 border-ink-100'

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-ink-300 hover:shadow-md">
      <button
        type="button"
        onClick={() => onSelect(listing)}
        className="flex h-full flex-col text-left"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-ink-50">
          {firstImage ? (
            <img
              src={`/api/images/${encodeURIComponent(firstImage)}`}
              alt={`${listing.haveSido} ${listing.haveDong} ${listing.haveType}`}
              loading="lazy"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-300">
              <Icon className="h-9 w-9 stroke-[1.6]" />
              <span className="text-xs font-medium text-ink-500">{listing.haveType}</span>
            </div>
          )}

          <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
            {listing.isSample && (
              <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-xs font-bold text-white">
                예시
              </span>
            )}
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusTone}`}>
              {STATUS_LABELS[listing.status]}
            </span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-ink-700 backdrop-blur-xs">
              {SELLER_LABELS[listing.sellerType]}
            </span>
          </div>

          {listing.imageIds.length > 0 && (
            <span className="absolute right-2.5 bottom-2.5 rounded-full bg-ink-900/75 px-2.5 py-0.5 text-xs font-semibold text-white">
              사진 {listing.imageIds.length}장
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 p-4">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs text-ink-500">
              <span className="inline-flex items-center gap-1 font-medium text-ink-700">
                <MapPin className="h-3.5 w-3.5 text-have-700" />
                {listing.haveSido} {listing.haveSigungu} {listing.haveDong}
              </span>
              <span>{formatRelativeDate(listing.createdAt)}</span>
            </div>
            <h3 className="line-clamp-2 text-base font-bold leading-snug text-ink-900">
              {listing.title}
            </h3>
          </div>

          <div className="mt-auto space-y-2 rounded-xl border border-line/80 bg-paper/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-have-50 px-1.5 py-0.5 text-[11px] font-bold text-have-700">
                  보유
                </span>
                <p className="mt-1 text-sm font-bold text-ink-900">
                  {listing.haveType} · {formatKoreanPrice(listing.havePriceManwon)}
                </p>
                <p className="text-xs text-ink-500">
                  융자/보증금 {formatKoreanPrice(listing.haveLoanManwon)}
                  {areaText ? ` · ${areaText}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-ink-300">
              <div className="h-px flex-1 bg-line" />
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-ink-500" />
              <div className="h-px flex-1 bg-line" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block rounded-md bg-want-50 px-1.5 py-0.5 text-[11px] font-bold text-want-700">
                  희망
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-ink-700 ring-1 ring-line">
                  {CASH_LABELS[listing.cashOption]}
                  {listing.cashLimitManwon ? ` (최대 ${formatKoreanPrice(listing.cashLimitManwon)})` : ''}
                </span>
              </div>
              <p className="mt-1 line-clamp-1 text-sm font-semibold text-ink-800">
                {listing.wantRegion} · {listing.wantTypes.join(', ')}
              </p>
            </div>
          </div>
        </div>
      </button>
    </article>
  )
}
