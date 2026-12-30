import { Prisma } from '@/generated/prisma/client'
import { INTERIOR_PHOTO_TOOL, ORIGINAL_PHOTO_TOOL, PRESENTATION_TOOL } from '@/lib/presentation-video/plan'

const without = (tools: string[]): Prisma.PhotoWhereInput => ({
  OR: [
    // The renders of before the column: SQL would drop them from a NOT.
    { toolsUsed: { equals: Prisma.AnyNull } },
    { NOT: { OR: tools.map(tool => ({ toolsUsed: { array_contains: [tool] } })) } },
  ],
})

/**
 * What an account has really had made for it: an erased render counts (it was made), a photo kept as
 * it was taken does not (nothing was rendered).
 */
export const MADE: Prisma.PhotoWhereInput = { status: { in: ['ENHANCED', 'EXPIRED'] }, AND: [without([INTERIOR_PHOTO_TOOL, ORIGINAL_PHOTO_TOOL])] }
/** The same, pictures only. */
export const MADE_PICTURES: Prisma.PhotoWhereInput = { status: MADE.status, AND: [without([INTERIOR_PHOTO_TOOL, ORIGINAL_PHOTO_TOOL, PRESENTATION_TOOL])] }
