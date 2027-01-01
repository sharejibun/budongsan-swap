import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ADDRESS_MASK, maskDetailedAddressText, validateRegionField } from '../shared/address'
import { validateAndNormalizeContact } from '../shared/contact'
import { filterListings } from '../shared/filters'
import { formatArea, formatKoreanPrice } from '../shared/format'
import { findMatchesForListing, scoreExchangePair } from '../shared/matching'
import type { Listing } from '../shared/types'
import { validateCreateListingInput } from '../shared/validation'
import { detectImageFormat } from '../netlify/lib/image-guard'
import { buildWebhookPayload } from '../netlify/lib/matching-service'
import { hashPassword, verifyAdminKeyOnly, verifyPassword } from '../netlify/lib/password'

function makeValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    sellerType: 'owner',
    haveSido: '서울',
    haveSigungu: '강남구',
    haveDong: '역삼1동',
    haveType: '오피스텔',
    havePriceManwon: 52000,
    haveLoanManwon: 15000,
    haveAreaSqm: 59.4,
    title: '역삼1동 역세권 오피스텔 교환 희망합니다',
    description: '현재 임차인 거주 중이며 84㎡ 아파트로 교환 원합니다. 2호선 도보 5분 거리입니다.',
    wantRegion: '경기 분당 / 용인',
    wantTypes: ['아파트', '단독/다가구'],
    wantNote: '추금 협의 가능',
    cashOption: 'can_pay',
    cashLimitManwon: 10000,
    imageIds: [],
    contactType: 'phone',
    contactValue: '01012345678',
    password: 'swap-pass-1234',
    website: '',
    ...overrides,
  }
}

function makeListing(overrides: Partial<Listing> = {}): Listing {
  return {
    id: 'listing-a',
    status: 'active',
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
    sellerType: 'owner',
    haveSido: '서울',
    haveSigungu: '강남구',
    haveDong: '역삼동',
    haveType: '오피스텔',
    havePriceManwon: 50000,
    haveLoanManwon: 10000,
    title: '역삼동 오피스텔 교환',
    description: '',
    wantRegion: '경기 분당',
    wantTypes: ['아파트'],
    wantNote: '',
    cashOption: 'can_pay',
    cashLimitManwon: 15000,
    imageIds: [],
    contactType: 'phone',
    contactValue: '010-1111-2222',
    ...overrides,
  }
}

describe('Address privacy & masking', () => {
  it('allows legal administrative names containing digits', () => {
    assert.equal(validateRegionField('sigungu', '성남시 분당구').ok, true)
    assert.equal(validateRegionField('dong', '역삼1동').ok, true)
    assert.equal(validateRegionField('dong', '종로1가').ok, true)
    assert.equal(validateRegionField('dong', '성수2가3동').ok, true)
  })

  it('rejects detailed address patterns in region fields', () => {
    assert.equal(validateRegionField('dong', '역삼동 123-45').ok, false)
    assert.equal(validateRegionField('dong', '101동 1204호').ok, false)
    assert.equal(validateRegionField('sigungu', '테헤란로 152').ok, false)
    assert.equal(validateRegionField('dong', '정자동 3층').ok, false)
  })

  it('masks detailed addresses in free text without corrupting quantities', () => {
    const input = '역삼동 723-11 래미안 101동 1204호 매물, 5억 2,000만원, 84㎡, 2호선 도보 5분'
    const masked = maskDetailedAddressText(input)
    assert.ok(masked.includes(ADDRESS_MASK))
    assert.ok(!masked.includes('723-11'))
    assert.ok(!masked.includes('101동'))
    assert.ok(!masked.includes('1204호'))
    assert.ok(masked.includes('5억 2,000만원'))
    assert.ok(masked.includes('84㎡'))
    assert.ok(masked.includes('2호선'))
  })
})

describe('Mandatory contact validation', () => {
  it('rejects missing or whitespace contact values', () => {
    assert.equal(validateAndNormalizeContact('phone', '').ok, false)
    assert.equal(validateAndNormalizeContact('phone', '   ').ok, false)
    assert.equal(validateAndNormalizeContact('openchat', '').ok, false)
    assert.equal(validateAndNormalizeContact('kakao_id', '').ok, false)
  })

  it('normalizes valid Korean phone numbers and rejects invalid ones', () => {
    const mobile = validateAndNormalizeContact('phone', '01012345678')
    assert.equal(mobile.ok, true)
    if (mobile.ok) assert.equal(mobile.contactValue, '010-1234-5678')

    const seoul = validateAndNormalizeContact('phone', '02 555 1234')
    assert.equal(seoul.ok, true)
    if (seoul.ok) assert.equal(seoul.contactValue, '02-555-1234')

    assert.equal(validateAndNormalizeContact('phone', '12345').ok, false)
  })

  it('validates openchat URLs and kakao IDs strictly', () => {
    assert.equal(validateAndNormalizeContact('openchat', 'https://open.kakao.com/o/gTest123').ok, true)
    assert.equal(validateAndNormalizeContact('openchat', 'https://evil.example.com/o/test').ok, false)
    assert.equal(validateAndNormalizeContact('kakao_id', 'swap_user.01').ok, true)
    assert.equal(validateAndNormalizeContact('kakao_id', 'ab').ok, false)
  })
})

describe('Create listing validation', () => {
  it('accepts valid input, masks accidental details, and normalizes phone', () => {
    const res = validateCreateListingInput(
      makeValidPayload({
        description: 'A동 302호 급교환, 2호선 인근',
      }),
    )
    assert.equal(res.ok, true)
    if (res.ok) {
      assert.equal(res.data.contactValue, '010-1234-5678')
      assert.ok(res.data.description.includes(ADDRESS_MASK))
      assert.ok(!res.data.description.includes('302호'))
    }
  })

  it('blocks registration when contact is missing or honeypot is filled', () => {
    assert.equal(validateCreateListingInput(makeValidPayload({ contactValue: '' })).ok, false)
    assert.equal(validateCreateListingInput(makeValidPayload({ website: 'https://spam.bot' })).ok, false)
    assert.equal(validateCreateListingInput(makeValidPayload({ password: '123' })).ok, false)
    assert.equal(
      validateCreateListingInput(
        makeValidPayload({ imageIds: ['11111111', '22222222', '33333333', '44444444'] }),
      ).ok,
      false,
    )
  })
})

describe('Password hashing, admin key & image magic bytes', () => {
  it('hashes and verifies passwords with unique random salts', () => {
    const h1 = hashPassword('secret-1234')
    const h2 = hashPassword('secret-1234')
    assert.notEqual(h1, h2)
    assert.equal(verifyPassword('secret-1234', h1), true)
    assert.equal(verifyPassword('wrong-pass', h1), false)
  })

  it('verifies ADMIN_DELETE_KEY in constant time', () => {
    const prev = process.env.ADMIN_DELETE_KEY
    process.env.ADMIN_DELETE_KEY = 'swap-adm-test-key'
    try {
      assert.equal(verifyAdminKeyOnly('swap-adm-test-key'), true)
      assert.equal(verifyAdminKeyOnly('wrong-key'), false)
    } finally {
      if (prev === undefined) delete process.env.ADMIN_DELETE_KEY
      else process.env.ADMIN_DELETE_KEY = prev
    }
  })

  it('verifies image magic bytes and rejects fake or oversized payloads', () => {
    assert.equal(detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime, 'image/jpeg')
    assert.equal(
      detectImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime,
      'image/png',
    )
    assert.equal(detectImageFormat(new TextEncoder().encode('<html>not-an-image</html>')), null)
    assert.equal(detectImageFormat(new Uint8Array(2 * 1024 * 1024 + 1)), null)
  })
})

describe('Filtering and Korean formatting', () => {
  it('formats Korean prices and areas accurately', () => {
    assert.equal(formatKoreanPrice(52000), '5억 2,000만원')
    assert.equal(formatKoreanPrice(10000), '1억원')
    assert.equal(formatKoreanPrice(0), '없음')
    assert.equal(formatArea(84), '84㎡ (약 25.4평)')
  })

  it('hides expired listings by default and includes them when status=all or expired', () => {
    const items: Listing[] = [
      makeListing({ id: '1', status: 'active' }),
      makeListing({ id: '2', status: 'completed', haveSido: '경기', haveSigungu: '성남시', haveDong: '정자동' }),
      makeListing({ id: '3', status: 'expired', haveDong: '서초동' }),
    ]

    assert.equal(filterListings(items, {}).length, 2)
    assert.equal(filterListings(items, { status: 'active_only' }).length, 1)
    assert.equal(filterListings(items, { status: 'expired' }).length, 1)
    assert.equal(filterListings(items, { status: 'all' }).length, 3)
  })
})

describe('Bidirectional auto-matching & webhook formatting', () => {
  it('scores mutual exchange pairs highly and rejects one-way mismatches or closed listings', () => {
    const source = makeListing({
      id: 'source',
      haveSido: '서울',
      haveSigungu: '강남구',
      haveDong: '역삼동',
      haveType: '오피스텔',
      havePriceManwon: 50000,
      wantRegion: '경기 분당',
      wantTypes: ['아파트'],
      cashOption: 'can_pay',
      cashLimitManwon: 15000,
    })

    const mutual = makeListing({
      id: 'mutual',
      haveSido: '경기',
      haveSigungu: '성남시 분당구',
      haveDong: '정자동',
      haveType: '아파트',
      havePriceManwon: 60000,
      wantRegion: '서울 강남',
      wantTypes: ['오피스텔'],
      cashOption: 'want_receive',
    })

    const oneWay = makeListing({
      id: 'oneway',
      haveSido: '경기',
      haveSigungu: '성남시 분당구',
      haveDong: '정자동',
      haveType: '아파트',
      wantRegion: '제주',
      wantTypes: ['토지/전원주택'],
    })

    const expired = makeListing({
      ...mutual,
      id: 'expired-match',
      status: 'expired',
    })

    const mutualScore = scoreExchangePair(source, mutual)
    assert.ok(mutualScore)
    assert.ok(mutualScore.score >= 90)
    assert.equal(scoreExchangePair(source, oneWay), null)
    assert.equal(scoreExchangePair(source, expired), null)

    const ranked = findMatchesForListing(source, [source, oneWay, expired, mutual], 5)
    assert.equal(ranked.length, 1)
    assert.equal(ranked[0].listingId, 'mutual')
  })

  it('formats Slack, Discord, and generic webhooks without leaking raw contact info', () => {
    const source = makeListing({ contactValue: '010-9999-8888' })
    const match = scoreExchangePair(
      source,
      makeListing({
        id: 'b',
        haveSido: '경기',
        haveSigungu: '성남시 분당구',
        haveDong: '정자동',
        haveType: '아파트',
        havePriceManwon: 52000,
        wantRegion: '수도권',
        wantTypes: ['무관'],
      }),
    )!

    const slack = buildWebhookPayload('https://hooks.slack.com/services/x/y/z', source, [match], 'https://budongsan-swap.netlify.app')
    const discord = buildWebhookPayload('https://discord.com/api/webhooks/1/2', source, [match])
    const generic = buildWebhookPayload('https://example.com/hook', source, [match])

    assert.equal(typeof slack.text, 'string')
    assert.equal(typeof discord.content, 'string')
    assert.equal(generic.event, 'exchange_match_found')
    assert.ok(!JSON.stringify(generic).includes('010-9999-8888'))
  })
})
