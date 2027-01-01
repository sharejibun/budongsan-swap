import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ImagePlus, LoaderCircle, ShieldAlert, Trash2, X } from 'lucide-react'
import { validateRegionField } from '../../shared/address'
import { validateAndNormalizeContact } from '../../shared/contact'
import { formatArea, formatKoreanPrice } from '../../shared/format'
import {
  ANY_TYPE,
  CASH_LABELS,
  CONTACT_LABELS,
  MAX_IMAGES,
  PROPERTY_TYPES,
  SELLER_LABELS,
  SIDO_LIST,
  type CashOption,
  type ContactType,
  type Listing,
  type MatchCandidate,
  type PropertyType,
  type SellerType,
} from '../../shared/types'
import { ApiError, createListingApi, uploadImageApi } from '../lib/api'
import { compressImageForUpload } from '../lib/compress-image'
import { useToast } from './Toast'

interface CreateListingModalProps {
  onClose: () => void
  onCreated: (listing: Listing, autoMatches: MatchCandidate[]) => void
}

interface PendingPhoto {
  id: string
  blob: Blob
  previewUrl: string
  filename: string
}

export function CreateListingModal({ onClose, onCreated }: CreateListingModalProps) {
  const { showToast } = useToast()

  const [sellerType, setSellerType] = useState<SellerType>('owner')
  const [haveSido, setHaveSido] = useState<string>('서울')
  const [haveSigungu, setHaveSigungu] = useState('')
  const [haveDong, setHaveDong] = useState('')
  const [haveType, setHaveType] = useState<PropertyType>('아파트')
  const [havePriceManwon, setHavePriceManwon] = useState('')
  const [haveLoanManwon, setHaveLoanManwon] = useState('0')
  const [haveAreaSqm, setHaveAreaSqm] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  const [wantRegion, setWantRegion] = useState('')
  const [wantTypes, setWantTypes] = useState<string[]>([ANY_TYPE])
  const [wantNote, setWantNote] = useState('')
  const [cashOption, setCashOption] = useState<CashOption>('negotiable')
  const [cashLimitManwon, setCashLimitManwon] = useState('')

  const [contactType, setContactType] = useState<ContactType>('phone')
  const [contactValue, setContactValue] = useState('')
  const [password, setPassword] = useState('')
  const [website, setWebsite] = useState('') // honeypot

  const [photos, setPhotos] = useState<PendingPhoto[]>([])
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  const priceNum = Number(havePriceManwon)
  const loanNum = Number(haveLoanManwon)
  const areaNum = Number(haveAreaSqm)
  const cashLimitNum = Number(cashLimitManwon)

  const toggleWantType = (type: string) => {
    setWantTypes((prev) => {
      if (type === ANY_TYPE) return [ANY_TYPE]
      const withoutAny = prev.filter((item) => item !== ANY_TYPE)
      if (withoutAny.includes(type)) {
        const next = withoutAny.filter((item) => item !== type)
        return next.length > 0 ? next : [ANY_TYPE]
      }
      return [...withoutAny, type]
    })
  }

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    const remaining = MAX_IMAGES - photos.length
    if (remaining <= 0) {
      showToast(`대표 사진은 최대 ${MAX_IMAGES}장까지 첨부할 수 있습니다.`, 'error')
      return
    }

    const targets = files.slice(0, remaining)
    for (const file of targets) {
      try {
        const { blob, previewUrl } = await compressImageForUpload(file)
        setPhotos((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            blob,
            previewUrl,
            filename: file.name || 'photo.jpg',
          },
        ])
      } catch (err) {
        showToast(err instanceof Error ? err.message : '사진 처리에 실패했습니다.', 'error')
      }
    }
  }

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  const validateClientQuick = (): Record<string, string> => {
    const next: Record<string, string> = {}
    const sigunguCheck = validateRegionField('sigungu', haveSigungu)
    if (!sigunguCheck.ok) next.haveSigungu = sigunguCheck.message
    const dongCheck = validateRegionField('dong', haveDong)
    if (!dongCheck.ok) next.haveDong = dongCheck.message
    if (!Number.isFinite(priceNum) || priceNum <= 0) next.havePriceManwon = '추정 가액(만원)을 입력해 주세요.'
    if (title.trim().length < 5) next.title = '매물 제목을 5자 이상 입력해 주세요.'
    if (wantRegion.trim().length < 2) next.wantRegion = '희망 지역을 입력해 주세요.'
    const contactCheck = validateAndNormalizeContact(contactType, contactValue)
    if (!contactCheck.ok) next.contactValue = contactCheck.message
    if (password.trim().length < 4 || password.trim().length > 20) {
      next.password = '관리 비밀번호는 4~20자로 입력해 주세요.'
    }
    return next
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const quickErrors = validateClientQuick()
    if (Object.keys(quickErrors).length > 0) {
      setFieldErrors(quickErrors)
      showToast(Object.values(quickErrors)[0], 'error')
      return
    }

    setSubmitting(true)
    setFieldErrors({})

    try {
      const uploadedImageIds: string[] = []
      for (const photo of photos) {
        const uploaded = await uploadImageApi(photo.blob, photo.filename)
        uploadedImageIds.push(uploaded.imageId)
      }

      const { listing: created, autoMatches } = await createListingApi({
        sellerType,
        haveSido,
        haveSigungu,
        haveDong,
        haveType,
        havePriceManwon: priceNum,
        haveLoanManwon: Number.isFinite(loanNum) && loanNum >= 0 ? loanNum : 0,
        haveAreaSqm: haveAreaSqm ? areaNum : undefined,
        title,
        description,
        wantRegion,
        wantTypes,
        wantNote,
        cashOption,
        cashLimitManwon: cashLimitManwon ? cashLimitNum : undefined,
        imageIds: uploadedImageIds,
        contactType,
        contactValue,
        password,
        website,
      })

      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      onCreated(created, autoMatches)
      if (autoMatches.length === 0) {
        showToast('교환 매물이 등록되었습니다.')
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fields)
        showToast(err.message, 'error')
      } else {
        showToast('매물 등록 중 오류가 발생했습니다.', 'error')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="create-modal-title" className="text-lg font-extrabold text-ink-900">
              교환 매물 올리기
            </h2>
            <p className="text-xs text-ink-500">로그인 없이 등록 · 상세주소 비공개 · 연락처 필수</p>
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

        <form onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Honeypot */}
          <div className="hidden" aria-hidden="true">
            <label>
              Website
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </label>
          </div>

          {/* 1. 상세주소 보호 안내 + 지역 */}
          <section className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-2xl border border-want-200 bg-want-50/70 p-3.5 text-xs leading-relaxed text-want-700">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong className="font-bold">개인정보 보호 원칙:</strong> 상세 번지·도로명번호·아파트 동/호수는 입력하지 마세요.{' '}
                <strong>시/도 · 시/군/구 · 읍/면/동</strong>까지만 공개되며, 본문에 실수로 적은 상세주소도 자동 마스킹됩니다.
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">등록자 구분</label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.entries(SELLER_LABELS) as [SellerType, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSellerType(key)}
                      className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition ${
                        sellerType === key
                          ? 'border-ink-900 bg-ink-900 text-white'
                          : 'border-line bg-white text-ink-700 hover:border-ink-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">보유 물건 유형</label>
                <select
                  value={haveType}
                  onChange={(e) => setHaveType(e.target.value as PropertyType)}
                  className="control text-sm"
                >
                  {PROPERTY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">시/도 *</label>
                <select
                  value={haveSido}
                  onChange={(e) => setHaveSido(e.target.value)}
                  className="control text-sm"
                >
                  {SIDO_LIST.map((sido) => (
                    <option key={sido} value={sido}>
                      {sido}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">시/군/구 *</label>
                <input
                  type="text"
                  value={haveSigungu}
                  onChange={(e) => setHaveSigungu(e.target.value)}
                  placeholder="예: 강남구, 성남시 분당구"
                  aria-invalid={Boolean(fieldErrors.haveSigungu)}
                  className="control text-sm"
                />
                {fieldErrors.haveSigungu && (
                  <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.haveSigungu}</p>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">읍/면/동 *</label>
                <input
                  type="text"
                  value={haveDong}
                  onChange={(e) => setHaveDong(e.target.value)}
                  placeholder="예: 역삼동, 정자동"
                  aria-invalid={Boolean(fieldErrors.haveDong)}
                  className="control text-sm"
                />
                {fieldErrors.haveDong && (
                  <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.haveDong}</p>
                )}
              </div>
            </div>
          </section>

          {/* 2. 보유 물건 스펙 */}
          <section className="space-y-3 rounded-2xl border border-have-200 bg-have-50/35 p-4">
            <h3 className="text-sm font-extrabold text-have-700">1. 내놓는 물건 (보유)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">추정 가액 (만원) *</label>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={havePriceManwon}
                  onChange={(e) => setHavePriceManwon(e.target.value)}
                  placeholder="예: 52000"
                  aria-invalid={Boolean(fieldErrors.havePriceManwon)}
                  className="control text-sm"
                />
                <p className="mt-1 text-xs font-semibold text-have-700">
                  {priceNum > 0 ? formatKoreanPrice(priceNum) : '숫자(만원 단위) 입력'}
                </p>
                {fieldErrors.havePriceManwon && (
                  <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.havePriceManwon}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">융자/보증금 (만원)</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={haveLoanManwon}
                  onChange={(e) => setHaveLoanManwon(e.target.value)}
                  placeholder="0"
                  className="control text-sm"
                />
                <p className="mt-1 text-xs text-ink-500">
                  {loanNum > 0 ? formatKoreanPrice(loanNum) : '없으면 0'}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">전용면적 (㎡, 선택)</label>
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  inputMode="decimal"
                  value={haveAreaSqm}
                  onChange={(e) => setHaveAreaSqm(e.target.value)}
                  placeholder="예: 84"
                  className="control text-sm"
                />
                <p className="mt-1 text-xs text-ink-500">
                  {areaNum > 0 ? formatArea(areaNum) : '㎡ 입력 시 평수 자동 계산'}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">매물 한줄 제목 * (5~60자)</label>
              <input
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 분당 정자동 오피스텔 ↔ 수도권 토지/아파트 교환 희망"
                aria-invalid={Boolean(fieldErrors.title)}
                className="control text-sm"
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.title}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">물건 설명 (선택, 최대 600자)</label>
              <textarea
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="임대 현황, 입지 장점, 교환 사유 등을 적어주세요. (상세 동/호수 입력 금지)"
                className="control text-sm"
              />
            </div>
          </section>

          {/* 3. 희망 물건 및 추금 */}
          <section className="space-y-3 rounded-2xl border border-want-200 bg-want-50/40 p-4">
            <h3 className="text-sm font-extrabold text-want-700">2. 원하는 교환 조건 (희망)</h3>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">희망 지역 * (2~50자)</label>
              <input
                type="text"
                maxLength={50}
                value={wantRegion}
                onChange={(e) => setWantRegion(e.target.value)}
                placeholder="예: 서울/경기권, 강원 전원주택, 전국 무관"
                aria-invalid={Boolean(fieldErrors.wantRegion)}
                className="control text-sm"
              />
              {fieldErrors.wantRegion && (
                <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.wantRegion}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">희망 물건 유형 * (복수 선택)</label>
              <div className="flex flex-wrap gap-1.5">
                {[ANY_TYPE, ...PROPERTY_TYPES].map((type) => {
                  const active = wantTypes.includes(type)
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleWantType(type)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-want-700 bg-want-700 text-white'
                          : 'border-line bg-white text-ink-700 hover:border-ink-300'
                      }`}
                    >
                      {type}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">추금(차액) 조건 *</label>
                <select
                  value={cashOption}
                  onChange={(e) => setCashOption(e.target.value as CashOption)}
                  className="control text-sm"
                >
                  {Object.entries(CASH_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">추금 한도 (만원, 선택)</label>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={cashLimitManwon}
                  onChange={(e) => setCashLimitManwon(e.target.value)}
                  placeholder="예: 10000 (1억원)"
                  className="control text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">희망 조건 메모 (선택)</label>
              <input
                type="text"
                maxLength={300}
                value={wantNote}
                onChange={(e) => setWantNote(e.target.value)}
                placeholder="예: 임대수익형 선호, 조건 맞으면 빠른 협의 가능"
                className="control text-sm"
              />
            </div>
          </section>

          {/* 4. 대표 사진 1~3장 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-extrabold text-ink-900">
                3. 대표 사진 (최대 {MAX_IMAGES}장, 자동 압축)
              </label>
              <span className="text-xs text-ink-500">{photos.length} / {MAX_IMAGES}</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {photos.map((photo) => (
                <div key={photo.id} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-ink-50">
                  <img src={photo.previewUrl} alt="업로드 미리보기" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(photo.id)}
                    aria-label="사진 삭제"
                    className="absolute top-1.5 right-1.5 rounded-full bg-ink-900/75 p-1.5 text-white hover:bg-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {photos.length < MAX_IMAGES && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line bg-paper/50 text-ink-500 transition hover:border-ink-500 hover:text-ink-900">
                  <ImagePlus className="h-6 w-6" />
                  <span className="text-xs font-semibold">사진 추가</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </section>

          {/* 5. 필수 연락처 + 관리 비밀번호 */}
          <section className="space-y-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-4">
            <h3 className="text-sm font-extrabold text-ink-900">4. 연락처(필수) 및 매물 관리 비밀번호</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-ink-700">연락처 유형 *</label>
                <select
                  value={contactType}
                  onChange={(e) => setContactType(e.target.value as ContactType)}
                  className="control text-sm"
                >
                  {Object.entries(CONTACT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-bold text-ink-700">
                  연락처 * (미기입 시 등록 불가)
                </label>
                <input
                  type="text"
                  value={contactValue}
                  onChange={(e) => setContactValue(e.target.value)}
                  placeholder={
                    contactType === 'phone'
                      ? '010-1234-5678'
                      : contactType === 'openchat'
                        ? 'https://open.kakao.com/o/...'
                        : '카카오톡 ID (3~30자)'
                  }
                  aria-invalid={Boolean(fieldErrors.contactValue)}
                  className="control text-sm"
                />
                {fieldErrors.contactValue && (
                  <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.contactValue}</p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink-700">
                매물 관리 비밀번호 * (4~20자, 상태 변경/삭제용)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="4~20자 입력"
                aria-invalid={Boolean(fieldErrors.password)}
                className="control text-sm"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs font-medium text-danger">{fieldErrors.password}</p>
              )}
            </div>
          </section>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={onClose} className="btn-quiet">
              취소
            </button>
            <button type="submit" disabled={submitting} className="btn-primary min-w-36">
              {submitting ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  등록 중...
                </>
              ) : (
                '교환 매물 등록하기'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
