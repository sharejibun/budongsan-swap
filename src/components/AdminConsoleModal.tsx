import { useState, type FormEvent } from 'react'
import {
  Bell,
  Clock,
  LoaderCircle,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { formatKoreanPrice, formatRelativeDate } from '../../shared/format'
import { STATUS_LABELS, type AdminOverview, type MaintenanceReport } from '../../shared/types'
import {
  ApiError,
  deleteListingApi,
  fetchAdminOverviewApi,
  runAdminMaintenanceApi,
  updateListingStatusApi,
} from '../lib/api'
import { useToast } from './Toast'

interface AdminConsoleModalProps {
  onClose: () => void
  onListingsChanged: () => void
}

export function AdminConsoleModal({ onClose, onListingsChanged }: AdminConsoleModalProps) {
  const { showToast } = useToast()
  const [adminKey, setAdminKey] = useState('')
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [lastReport, setLastReport] = useState<MaintenanceReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadOverview = async (keyToUse: string) => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchAdminOverviewApi(keyToUse)
      setOverview(data)
      setLastReport(data.lastMaintenance)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '인증에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (!adminKey.trim()) {
      setError('ADMIN_DELETE_KEY를 입력해 주세요.')
      return
    }
    await loadOverview(adminKey.trim())
  }

  const handleRunMaintenance = async (dryRun: boolean) => {
    setLoading(true)
    try {
      const report = await runAdminMaintenanceApi(adminKey.trim(), dryRun)
      setLastReport(report)
      showToast(
        dryRun
          ? `미리보기: 만료 대상 ${report.archivedCount}건 · 고아 사진 ${report.orphanImagesFound}건`
          : `자동 정리 완료: 만료 ${report.archivedCount}건 · 고아 사진 삭제 ${report.deletedOrphanImages}건`,
      )
      if (!dryRun) {
        await loadOverview(adminKey.trim())
        onListingsChanged()
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '정리 실행에 실패했습니다.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickExpire = async (id: string) => {
    try {
      await updateListingStatusApi(id, adminKey.trim(), 'expired')
      showToast('기간만료 처리되었습니다.')
      await loadOverview(adminKey.trim())
      onListingsChanged()
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '처리에 실패했습니다.', 'error')
    }
  }

  const handleQuickDelete = async (id: string) => {
    if (!window.confirm('이 매물과 사진을 즉시 삭제할까요?')) return
    try {
      await deleteListingApi(id, adminKey.trim())
      showToast('매물이 삭제되었습니다.')
      await loadOverview(adminKey.trim())
      onListingsChanged()
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '삭제에 실패했습니다.', 'error')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-console-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-have-700" />
            <div>
              <h2 id="admin-console-title" className="text-base font-extrabold text-ink-900">
                운영자 자동화 콘솔
              </h2>
              <p className="text-xs text-ink-500">자동 만료·고아사진 정리·양방향 매칭 로그·매물 제어</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-ink-500 hover:bg-ink-50 hover:text-ink-900"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {!overview ? (
            <form onSubmit={handleLogin} className="mx-auto max-w-md space-y-4 py-6">
              <p className="text-sm text-ink-700">
                Netlify 환경변수에 설정된 <strong>ADMIN_DELETE_KEY</strong>를 입력하면 전체 매물 및 자동화 상태를 제어할 수 있습니다.
              </p>
              <input
                type="password"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder="ADMIN_DELETE_KEY 입력"
                className="control text-sm"
              />
              {error && <p className="text-xs font-semibold text-danger">{error}</p>}
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : '운영자 콘솔 열기'}
              </button>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-line bg-paper/60 p-3">
                  <p className="text-xs text-ink-500">전체 / 거래중</p>
                  <p className="mt-1 text-lg font-extrabold text-ink-900">
                    {overview.counts.total} / <span className="text-have-700">{overview.counts.active}</span>
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-paper/60 p-3">
                  <p className="text-xs text-ink-500">협의 / 완료</p>
                  <p className="mt-1 text-lg font-extrabold text-ink-900">
                    {overview.counts.negotiating} / {overview.counts.completed}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-paper/60 p-3">
                  <p className="text-xs text-ink-500">자동 만료됨</p>
                  <p className="mt-1 text-lg font-extrabold text-want-700">{overview.counts.expired}건</p>
                </div>
                <div className="rounded-2xl border border-line bg-paper/60 p-3">
                  <p className="text-xs text-ink-500">사진 / 고아사진</p>
                  <p className="mt-1 text-lg font-extrabold text-ink-900">
                    {overview.counts.images} / {overview.counts.orphanImages}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-ink-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-ink-800 ring-1 ring-line">
                      <Clock className="h-3.5 w-3.5 text-have-700" />
                      {overview.configStatus.scheduleCron} ({overview.configStatus.archiveAfterDays}일 기준)
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        overview.configStatus.webhookConfigured
                          ? 'bg-have-50 text-have-700'
                          : 'bg-white text-ink-500 ring-1 ring-line'
                      }`}
                    >
                      <Bell className="h-3.5 w-3.5" />
                      Webhook {overview.configStatus.webhookConfigured ? '연결됨' : '미설정'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        overview.configStatus.telegramConfigured
                          ? 'bg-have-50 text-have-700'
                          : 'bg-white text-ink-500 ring-1 ring-line'
                      }`}
                    >
                      <Bell className="h-3.5 w-3.5" />
                      Telegram {overview.configStatus.telegramConfigured ? '연결됨' : '미설정'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleRunMaintenance(true)}
                      className="btn-quiet min-h-9 px-3 py-1.5 text-xs"
                    >
                      드라이런 미리보기
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleRunMaintenance(false)}
                      className="btn-primary min-h-9 px-3 py-1.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      지금 자동정리 실행
                    </button>
                  </div>
                </div>

                {lastReport && (
                  <p className="mt-2.5 text-xs text-ink-700">
                    최근 점검({formatRelativeDate(lastReport.runAt)}{lastReport.dryRun ? ', 드라이런' : ''}):
                    매물 {lastReport.scannedListings}건 검사 · 만료 {lastReport.archivedCount}건 · 고아 사진 {lastReport.orphanImagesFound}건
                    {lastReport.dryRun ? ' 발견' : ` (삭제 ${lastReport.deletedOrphanImages}건)`}
                  </p>
                )}
              </div>

              {overview.recentMatches.length > 0 && (
                <div className="space-y-2">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink-900">
                    <Sparkles className="h-4 w-4 text-have-700" />
                    최근 양방향 자동 매칭 로그
                  </h3>
                  <div className="space-y-2">
                    {overview.recentMatches.slice(0, 5).map((log) => (
                      <div key={log.id} className="rounded-xl border border-line bg-white p-3 text-xs">
                        <div className="flex items-center justify-between gap-2 font-bold text-ink-900">
                          <span className="truncate">{log.sourceTitle}</span>
                          <span className="shrink-0 text-have-700">
                            추천 {log.matches.length}건 · 최고 {log.matches[0]?.score ?? 0}%
                          </span>
                        </div>
                        <p className="mt-1 text-ink-500">{formatRelativeDate(log.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-ink-900">전체 매물 빠른 관리 ({overview.listings.length}건)</h3>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {overview.listings.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-ink-50 px-1.5 py-0.5 font-bold text-ink-700">
                            {STATUS_LABELS[item.status]}
                          </span>
                          <span className="truncate font-bold text-ink-900">{item.title}</span>
                        </div>
                        <p className="mt-0.5 text-ink-500">
                          {item.haveSido} {item.haveSigungu} {item.haveDong} · {formatKoreanPrice(item.havePriceManwon)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {item.status !== 'expired' && (
                          <button
                            type="button"
                            onClick={() => void handleQuickExpire(item.id)}
                            className="rounded-lg border border-line px-2.5 py-1.5 font-semibold text-ink-700 hover:bg-ink-50"
                          >
                            만료처리
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleQuickDelete(item.id)}
                          className="rounded-lg border border-danger/30 px-2.5 py-1.5 font-semibold text-danger hover:bg-danger/5"
                          aria-label="매물 삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
