const MAX_DIMENSION = 1200
const JPEG_QUALITY = 0.82

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('이미지 파일을 읽을 수 없습니다.'))
    }
    img.src = url
  })
}

export async function compressImageForUpload(file: File): Promise<{ blob: Blob; previewUrl: string }> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowed.includes(file.type)) {
    throw new Error('JPG, PNG, WebP 형식의 사진만 업로드할 수 있습니다.')
  }

  const img = await loadImage(file)
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('브라우저 이미지 처리 컨텍스트를 생성하지 못했습니다.')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error('사진 압축 중 오류가 발생했습니다.'))
          return
        }
        resolve(result)
      },
      'image/jpeg',
      JPEG_QUALITY,
    )
  })

  if (blob.size > 2 * 1024 * 1024) {
    throw new Error('압축 후에도 사진 크기가 2MB를 초과합니다. 다른 사진을 선택해 주세요.')
  }

  const previewUrl = URL.createObjectURL(blob)
  return { blob, previewUrl }
}
