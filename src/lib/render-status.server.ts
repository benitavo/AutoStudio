import type { Photo } from '@/generated/prisma/client'

const FAILED_MESSAGE = "Le rendu a échoué, aucun crédit n'a été consommé. Veuillez réessayer."

/** A render's row, told as the route that makes it would have answered (render-request.ts). */
export function renderStatus(photo: Photo | null) {
  if (!photo) return { state: 'unknown' as const }
  if (photo.status === 'ENHANCED' && photo.enhancedUrl) {
    return {
      state: 'done' as const,
      result: { index: 0, photoId: photo.id, originalUrl: photo.originalUrl, enhancedUrl: photo.enhancedUrl, processingMs: photo.processingMs ?? undefined },
    }
  }
  if (photo.status === 'PROCESSING') return { state: 'processing' as const }
  const failure = (photo.generationInput as { failure?: { message?: string; status?: number } } | null)?.failure
  return { state: 'failed' as const, result: { index: 0, photoId: photo.id, error: failure?.message ?? FAILED_MESSAGE, status: failure?.status } }
}
