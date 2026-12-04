import { NextRequest } from 'next/server'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { listGoals, createGoal, updateGoalStatus, deleteGoal } from '@/lib/goals'

const CreateSchema = z.object({
  title: z.string().min(1).max(200),
  detail: z.string().max(1000).optional(),
  due_date: z.string().max(20).nullable().optional(),
})

const PatchSchema = z.object({
  id: z.string(),
  status: z.enum(['active', 'done', 'abandoned']),
})

export async function GET() {
  const userId = await resolveUserId()
  return Response.json({ goals: listGoals(userId) })
}

export async function POST(req: NextRequest) {
  const userId = await resolveUserId()
  const body = await req.json()
  const input = CreateSchema.parse(body)
  return Response.json({ goal: createGoal(userId, input) })
}

export async function PATCH(req: NextRequest) {
  const userId = await resolveUserId()
  const body = await req.json()
  const { id, status } = PatchSchema.parse(body)
  updateGoalStatus(userId, id, status)
  return Response.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  const userId = await resolveUserId()
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return Response.json({ error: 'Missing id' }, { status: 400 })
  deleteGoal(userId, id)
  return Response.json({ ok: true })
}
