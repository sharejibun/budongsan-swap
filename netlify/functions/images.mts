import { randomUUID } from 'node:crypto'
import type { Config, Context } from '@netlify/functions'
import { MAX_IMAGE_BYTES } from '../../shared/types'
import { getImagesStore } from '../lib/blobs'
import { errorResponse, jsonResponse, logEvent } from '../lib/http'
import { detectImageFormat } from '../lib/image-guard'

const IMAGE_PREFIX = 'images/'
const SAFE_IMAGE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/

export const config: Config = {
  path: ['/api/images', '/api/images/:imageId'],
  method: ['GET', 'POST'],
  rateLimit: {
    action: 'rate_limit',
    aggregateBy: ['ip'],
    windowSize: 60,
    windowLimit: 30,
  } as NonNullable<Config['rateLimit']>,
}

export default async (req: Request, context: Context): Promise<Response> => {
  const imageIdParam = context.params?.imageId
  const store = getImagesStore()

  try {
    if (req.method === 'GET' && imageIdParam) {
      if (!SAFE_IMAGE_ID_RE.test(imageIdParam)) {
        return errorResponse(400, '유효하지 않은 이미지 ID입니다.')
      }

      const entry = await store.getWithMetadata(`${IMAGE_PREFIX}${imageIdParam}`, {
        type: 'arrayBuffer',
      })
      if (!entry || !entry.data) {
        return errorResponse(404, '사진을 찾을 수 없습니다.')
      }

      const contentType =
        typeof entry.metadata?.contentType === 'string'
          ? entry.metadata.contentType
          : 'image/jpeg'

      return new Response(entry.data, {
        status: 200,
        headers: {
          'content-type': contentType,
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
        },
      })
    }

    if (req.method === 'POST' && !imageIdParam) {
      const formData = await req.formData().catch(() => null)
      if (!formData) {
        return errorResponse(400, 'multipart/form-data 형식으로 사진을 전송해 주세요.')
      }

      const file = formData.get('file')
      if (!(file instanceof File)) {
        return errorResponse(400, '업로드할 사진 파일(file)이 필요합니다.')
      }

      if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
        return errorResponse(400, '사진 파일 크기는 2MB 이하만 업로드할 수 있습니다.')
      }

      const buffer = await file.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      const detected = detectImageFormat(bytes)
      if (!detected) {
        return errorResponse(400, '유효한 JPG, PNG, WebP 이미지 파일만 업로드할 수 있습니다.')
      }

      const imageId = randomUUID()
      await store.set(`${IMAGE_PREFIX}${imageId}`, buffer, {
        metadata: {
          contentType: detected.mime,
          size: bytes.byteLength,
          createdAt: new Date().toISOString(),
        },
      })

      logEvent('info', 'image_uploaded', {
        imageId,
        mime: detected.mime,
        bytes: bytes.byteLength,
      })

      return jsonResponse(
        {
          imageId,
          url: `/api/images/${imageId}`,
        },
        201,
      )
    }

    return errorResponse(405, '허용되지 않은 요청 방식입니다.')
  } catch (err) {
    logEvent('error', 'images_unhandled_error', {
      method: req.method,
      error: err instanceof Error ? err.message : 'unknown',
    })
    return errorResponse(500, '사진 처리 중 오류가 발생했습니다.')
  }
}
