# 부동산 교환 채널 (budongsan-swap)

로그인 없이 보유 부동산과 희망 교환 조건, 대표 사진(1~3장)을 등록하고, 상세 주소는 읍/면/동까지만 공개하는 **완전 자동화 부동산 교환 전문 채널**입니다.

## 자동화 시스템 구성

1. **양방향 자동 매칭 엔진 & 즉시 알림**
   - 신규 매물 등록 시 `(내 보유 물건 ↔ 상대 희망 조건) AND (상대 보유 물건 ↔ 내 희망 조건)` 및 추금 조건을 점수화해 추천 매물을 자동 탐지합니다.
   - `MATCH_WEBHOOK_URL`(Slack/Discord/일반 웹훅) 또는 `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` 설정 시 신규 매칭 발생 즉시 비동기 푸시 알림을 전송합니다.
2. **30일 미갱신 매물 자동 만료 & 고아 사진 정리 (Scheduled Function)**
   - `netlify/functions/auto-archive.mts`가 매일 새벽 3시(KST, `0 18 * * *` UTC) 자동 실행되어 `ARCHIVE_AFTER_DAYS`(기본 30일) 경과 매물을 `기간만료`로 전환하고, 미연결 고아 이미지를 정리합니다.
   - 등록자는 상세 화면의 **30일 연장(재활성화)** 버튼으로 1클릭 복구할 수 있습니다.
3. **운영자 자동화 콘솔 (`?admin=1` 또는 하단 푸터)**
   - `ADMIN_DELETE_KEY`로 인증해 전체 통계, 최근 자동 매칭 로그, 드라이런/즉시 정리 실행, 매물 만료·삭제를 제어합니다.
4. **제로-크레딧 CI/CD & 원클릭 배포**
   - GitHub Actions(`.github/workflows/ci-deploy.yml`)가 push/PR마다 테스트·빌드를 자동 검증합니다.
   - 로컬에서는 `.\deploy.ps1` 실행 한 번으로 테스트 → 빌드 → Netlify 배포가 완료됩니다.

## 로컬 실행 및 검증

```powershell
npm.cmd install
npm.cmd run test          # 도메인/보안/매칭 단위 테스트
npm.cmd run build         # TypeScript 검사 + Vite 프로덕션 빌드
npx.cmd netlify-cli dev   # 로컬 Functions + Blobs 에뮬레이션
```

## 환경 변수

| 변수명 | 필수 | 설명 |
|---|---|---|
| `ADMIN_DELETE_KEY` | 권장 | 운영자 콘솔 접속 및 모든 매물 상태 변경·삭제 마스터 키 |
| `ARCHIVE_AFTER_DAYS` | 선택 | 자동 만료 기준 일수 (기본값 `30`) |
| `MATCH_WEBHOOK_URL` | 선택 | Slack / Discord / 일반 Webhook URL (매칭·정리 알림) |
| `TELEGRAM_BOT_TOKEN` | 선택 | 텔레그램 봇 토큰 (`TELEGRAM_CHAT_ID`와 함께 사용) |
| `TELEGRAM_CHAT_ID` | 선택 | 텔레그램 알림 수신 채팅방 ID |
