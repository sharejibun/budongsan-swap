import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { formatArea, formatKoreanPrice, formatRelativeDate } from '../../shared/format'
import { findMatchesForListing } from '../../shared/matching'
import {
  CASH_LABELS,
  CONTACT_LABELS,
  SELLER_LABELS,
  STATUS_LABELS,
  type Listing,
  type ListingStatus,
} from '../../shared/types'
import { ApiError, deleteListingApi, updateListingStatusApi } from '../lib/api'
import { useToast } from './Toast'

interface ListingDetailModalProps {
  listing: Listing
  allListings: Listing[]
  onClose: () => void
  onSelectListing: (listing: Listing) => void
  onUpdated: (listing: Listing) => void
  onDeleted: (id: string) => void
}

export function ListingDetailModal({
  listing,
  allListings,
  onClose,
  onSelectListing,
  onUpdated,
  onDeleted,
}: ListingDetailModalProps) {
  const { showToast } = useToast()
  const [photoIdx, setPhotoIdx] = useState(0)
  const [contactRevealed, setContactRevealed] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [nextStatus, setNextStatus] = useState<ListingStatus>(listing.status)
  const [busy, setBusy] = useState(false)
  const [manageError, setManageError] = useState('')

  const areaText = formatArea(listing.haveAreaSqm)
  const images = listing.imageIds

  const recommendedMatches = useMemo(
    () => (listing.isSample ? [] : findMatchesForListing(listing, allListings, 3)),
    [listing, allListings],
  )

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${label} 복사되었습니다.`)
    } catch {
      showToast('클립보드 복사에 실패했습니다.', 'error')
    }
  }

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?item=${encodeURIComponent(listing.id)}`
    await handleCopy(shareUrl, '매물 공유 링크가')
  }

  const handleStatusUpdate = async (forceActiveRenew = false) => {
    if (listing.isSample) return
    if (!password.trim()) {
      setManageError('등록 시 설정한 관리 비밀번호를 입력해 주세요.')
      return
    }
    setBusy(true)
    setManageError('')
    try {
      const targetStatus: ListingStatus = forceActiveRenew ? 'active' : nextStatus
      const updated = await updateListingStatusApi(
        listing.id,
        password,
        targetStatus,
        forceActiveRenew,
      )
      onUpdated(updated)
      setNextStatus(updated.status)
      showToast(forceActiveRenew ? '매물이 30일 연장(재활성화)되었습니다.' : '거래 상태가 변경되었습니다.')
      setPassword('')
    } catch (err) {
      setManageError(err instanceof ApiError ? err.message : '상태 변경에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (listing.isSample) return
    if (!password.trim()) {
      setManageError('삭제하려면 관리 비밀번호를 입력해 주세요.')
      return
    }
    if (!window.confirm('이 교환 매물과 첨부된 사진을 완전히 삭제할까요?')) return
    setBusy(true)
    setManageError('')
    try {
      await deleteListingApi(listing.id, password)
      onDeleted(listing.id)
      showToast('매물이 삭제되었습니다.')
    } catch (err) {
      setManageError(err instanceof ApiError ? err.message : '삭제에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {listing.isSample && (
              <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-xs font-bold text-white">
                예시 매물
              </span>
            )}
            <span className="rounded-full bg-have-50 px-2.5 py-0.5 text-xs font-bold text-have-700">
              {STATUS_LABELS[listing.status]}
            </span>
            <span className="text-xs font-medium text-ink-500">
              {SELLER_LABELS[listing.sellerType]} · {formatRelativeDate(listing.createdAt)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {!listing.isSample && (
              <button
                type="button"
                onClick={handleShare}
                className="rounded-xl p-2 text-ink-500 hover:bg-ink-50 hover:text-ink-900"
                title="공유 링크 복사"
                aria-label="공유 링크 복사"
              >
                <Share2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-ink-500 hover:bg-ink-50 hover:text-ink-900"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {images.length > 0 && (
            <div className="relative overflow-hidden rounded-2xl bg-ink-50">
              <img
                src={`/api/images/${encodeURIComponent(images[photoIdx])}`}
                alt={`매물 사진 ${photoIdx + 1}`}
                className="aspect-[16/10] w-full object-cover"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((idx) => (idx - 1 + images.length) % images.length)}
                    aria-label="이전 사진"
                    className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded-full bg-ink-900/70 p-2 text-white hover:bg-ink-900"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((idx) => (idx + 1) % images.length)}
                    aria-label="다음 사진"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full bg-ink-900/70 p-2 text-white hover:bg-ink-900"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <span className="absolute right-3 bottom-3 rounded-full bg-ink-900/75 px-3 py-1 text-xs font-semibold text-white">
                    {photoIdx + 1} / {images.length}
                  </span>
                </>
              )}
            </div>
          )}

          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-have-700">
              <MapPin className="h-4 w-4" />
              {listing.haveSido} {listing.haveSigungu} {listing.haveDong}
              <span className="text-xs font-normal text-ink-500">(상세주소 비공개)</span>
            </p>
            <h2 id="detail-title" className="mt-1 text-xl font-extrabold text-ink-900">
              {listing.title}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-have-200 bg-have-50/50 p-4">
              <span className="inline-block rounded-md bg-have-700 px-2 py-0.5 text-xs font-bold text-white">
                내놓는 물건 (보유)
              </span>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">유형</dt>
                  <dd className="font-semibold text-ink-900">{listing.haveType}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">추정 가액</dt>
                  <dd className="font-bold text-ink-900">{formatKoreanPrice(listing.havePriceManwon)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">융자/보증금</dt>
                  <dd className="font-semibold text-ink-900">{formatKoreanPrice(listing.haveLoanManwon)}</dd>
                </div>
                {areaText && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-500">전용면적</dt>
                    <dd className="font-semibold text-ink-900">{areaText}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-2xl border border-want-200 bg-want-50/60 p-4">
              <span className="inline-flex items-center gap-1 rounded-md bg-want-700 px-2 py-0.5 text-xs font-bold text-white">
                <ArrowLeftRight className="h-3 w-3" />
                원하는 물건 (희망)
              </span>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">희망 지역</dt>
                  <dd className="text-right font-semibold text-ink-900">{listing.wantRegion}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">희망 유형</dt>
                  <dd className="text-right font-semibold text-ink-900">{listing.wantTypes.join(', ')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-500">추금 조건</dt>
                  <dd className="text-right font-bold text-want-700">
                    {CASH_LABELS[listing.cashOption]}
                    {listing.cashLimitManwon ? ` (최대 ${formatKoreanPrice(listing.cashLimitManwon)})` : ''}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {(listing.description || listing.wantNote) && (
            <div className="space-y-3 rounded-2xl border border-line bg-paper/50 p-4 text-sm leading-relaxed text-ink-800">
              {listing.description && (
                <div>
                  <h4 className="mb-1 text-xs font-bold text-ink-500">보유 물건 상세 설명</h4>
                  <p className="whitespace-pre-line">{listing.description}</p>
                </div>
              )}
              {listing.wantNote && (
                <div className={listing.description ? 'border-t border-line pt-3' : ''}>
                  <h4 className="mb-1 text-xs font-bold text-ink-500">희망 교환 조건 메모</h4>
                  <p className="whitespace-pre-line">{listing.wantNote}</p>
                </div>
              )}
            </div>
          )}

          {recommendedMatches.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-have-200 bg-have-50/40 p-4">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-have-700">
                <Sparkles className="h-4 w-4" />
                양방향 자동 추천 교환 매물 ({recommendedMatches.length}건)
              </div>
              <div className="space-y-2">
                {recommendedMatches.map((match) => {
                  const target = allListings.find((item) => item.id === match.listingId)
                  if (!target) return null
                  return (
                    <button
                      key={match.listingId}
                      type="button"
                      onClick={() => {
                        setPhotoIdx(0)
                        setContactRevealed(false)
                        onSelectListing(target)
                      }}
                      className="flex w-full items-start justify-between gap-3 rounded-xl border border-line bg-white p-3 text-left transition hover:border-have-700"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-have-700 px-1.5 py-0.5 text-[11px] font-bold text-white">
                            {match.score}% 일치
                          </span>
                          <span className="text-xs font-semibold text-ink-500">{match.haveSummary}</span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-sm font-bold text-ink-900">{match.title}</p>
                        <p className="mt-0.5 text-[11px] text-have-700">{match.reasons.join(' · ')}</p>
                      </div>
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-ink-300" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-ink-100 bg-ink-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-ink-900">
                <ShieldCheck className="h-4 w-4 text-have-700" />
                교환 문의 연락처 ({CONTACT_LABELS[listing.contactType]})
              </div>
              {!contactRevealed && (
                <button
                  type="button"
                  onClick={() => setContactRevealed(true)}
                  className="btn-primary px-3.5 py-2 text-xs"
                >
                  연락처 확인하기
                </button>
              )}
            </div>

            {contactRevealed ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-3">
                <span className="font-mono text-sm font-bold text-ink-900">{listing.contactValue}</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(listing.contactValue, '연락처가')}
                    className="btn-quiet min-h-9 px-3 py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    복사
                  </button>
                  {listing.contactType === 'phone' && !listing.isSample && (
                    <a
                      href={`tel:${listing.contactValue.replace(/[^0-9]/g, '')}`}
                      className="btn-primary min-h-9 px-3 py-1.5 text-xs"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      전화 걸기
                    </a>
                  )}
                  {listing.contactType === 'openchat' && !listing.isSample && (
                    <a
                      href={listing.contactValue}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary min-h-9 px-3 py-1.5 text-xs"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      오픈채팅 열기
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-ink-500">
                무단 수집 방지를 위해 버튼을 누르면 등록된 연락처가 표시됩니다.
              </p>
            )}
          </div>

          {!listing.isSample && (
            <div className="border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setManageOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-500 hover:text-ink-900"
              >
                <Lock className="h-3.5 w-3.5" />
                등록자 매물 관리 (상태 변경 / 30일 연장 / 삭제)
              </button>

              {manageOpen && (
                <div className="mt-3 space-y-3 rounded-2xl border border-line bg-paper/50 p-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="매물 관리 비밀번호 입력"
                      className="control h-11 text-sm"
                    />
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as ListingStatus)}
                      className="control h-11 text-sm"
                    >
                      {Object.entries(STATUS_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {manageError && <p className="text-xs font-semibold text-danger">{manageError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStatusUpdate(false)}
                      className="btn-primary min-h-10 px-4 text-xs"
                    >
                      상태 변경 저장
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStatusUpdate(true)}
                      className="btn-quiet min-h-10 px-4 text-xs text-have-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      30일 연장(재활성화)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete()}
                      className="btn min-h-10 border border-danger/30 bg-white px-4 text-xs text-danger hover:bg-danger/5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      매물 삭제
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
