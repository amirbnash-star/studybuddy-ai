import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { getDb } from '@/lib/db'
import { saveSession } from '@/lib/memory'
import { parseVivaNotes } from '@/lib/viva-notes'

vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))
import VivaNotesPage from '@/app/viva/page'

const render = async () => renderToStaticMarkup(await VivaNotesPage())

beforeEach(() => getDb().exec('DELETE FROM sessions'))

it('splits the requested format into lists', () => {
  expect(
    parseVivaNotes(
      '**Covered**\n- Sampling\n\n**Weak answers**\n- **Why 12 interviews?** No saturation argument.\n- Why not a survey?\n\n**Now solid**\nNone',
    ),
  ).toEqual({
    covered: ['Sampling'],
    weak: ['Why 12 interviews? No saturation argument.', 'Why not a survey?'],
    solid: [],
  })
})

it('copes with other heading styles, numbering and wrapped items', () => {
  expect(
    parseVivaNotes(
      '**Covered:** Sampling\n## Weak Answers:\n1. Why 12?\n   - No saturation argument\n2. Covered bias poorly\n* Weak answers on theory\n### Now solid\nNone.',
    ),
  ).toEqual({
    covered: ['Sampling'],
    weak: ['Why 12? No saturation argument', 'Covered bias poorly', 'Weak answers on theory'],
    solid: [],
  })
})

it('does not report an empty list when the format is unknown', () => {
  expect(parseVivaNotes('The student struggled with sampling.')).toBeNull()
})

it('shows only this student\'s latest notes', async () => {
  saveSession('student', '### Mock viva — 2026-12-27 (4 messages)\n**Weak answers**\n- Why 12 interviews?', 4, 'viva')
  saveSession('other', '**Weak answers**\n- Private to someone else', 4, 'viva')
  const html = await render()
  expect(html).toContain('Why 12 interviews?')
  expect(html).toContain('Practice these again')
  expect(html).not.toContain('Private to someone else')
  expect(html).not.toContain('4 messages')
})

it('shows notes in an unknown format as they are, escaped', async () => {
  saveSession('student', 'Struggled with <script>sampling', 4, 'viva')
  const html = await render()
  expect(html).toContain('Struggled with &lt;script&gt;sampling')
  expect(html).not.toContain('No weak answers')
})

it('invites a student with no viva to start one', async () => {
  saveSession('student', 'study notes', 4)
  const html = await render()
  expect(html).toContain('Start a mock viva')
  expect(html).not.toContain('study notes')
})
