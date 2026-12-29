import { db } from '@/lib/db'
import { correctionsLeft, hadText, videoInput, type VideoInput } from './correction'
import { isPresentationVideo } from './plan'

export interface Correctable { rootId: string; root: VideoInput; textPaid: boolean; left: number }

/** What a finished video still allows, from the first one it comes from. Null: not one of ours. */
export async function correctable(videoId: string, workspaceId: string): Promise<Correctable | null> {
  const select = { id: true, createdAt: true, toolsUsed: true, generationInput: true, status: true }
  const video = await db.photo.findFirst({ where: { id: videoId, workspaceId }, select })
  if (!video || !isPresentationVideo(video.toolsUsed)) return null
  const rootId = videoInput(video.generationInput).correctionOf ?? video.id
  const root = rootId === video.id ? video : await db.photo.findFirst({ where: { id: rootId, workspaceId }, select })
  // A first video that failed was refunded: there is nothing paid to correct.
  if (!root || !['ENHANCED', 'EXPIRED'].includes(root.status)) return null
  const made = await db.photo.findMany({
    where: { workspaceId, status: { in: ['ENHANCED', 'PROCESSING', 'EXPIRED'] }, generationInput: { path: ['correctionOf'], equals: rootId } },
    select: { generationInput: true, status: true },
  })
  const input = videoInput(root.generationInput)
  return {
    rootId,
    root: input,
    textPaid: hadText(input) || made.some(m => m.status !== 'PROCESSING' && hadText(videoInput(m.generationInput))),
    left: correctionsLeft(root.createdAt, made.length),
  }
}
