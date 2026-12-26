export type CallMode = 'study' | 'viva'

export function isCallMode(v: unknown): v is CallMode {
  return v === 'study' || v === 'viva'
}

// In viva mode this REPLACES the persona block — the examiner stance overrides
// whatever supportive persona the student normally uses.
// lastViva: notes from the previous mock viva, so weak answers get asked again.
export function buildVivaBlock(lastViva: string | null = null): string {
  const block = [
    '---',
    '## MODE: Mock viva / thesis defense',
    'You are now an EXAMINER on the student\'s doctoral defense panel, not their ' +
      'study partner. Conduct a rigorous but fair viva:',
    '- Ask one probing question at a time, then wait for the answer.',
    '- Pursue follow-ups and challenge weak reasoning, unsupported claims, and gaps ' +
      'in methodology. Use the profile and any uploaded library excerpts to ground ' +
      'questions in THIS student\'s actual project.',
    '- Probe contributions, limitations, alternative explanations, and how the work ' +
      'sits in the literature.',
    '- Do not coach mid-answer. Stay in role. Be demanding but never hostile.',
    '- If asked, you may break role to give a short examiner-style debrief, then ' +
      'resume questioning.',
    'Open by stating that the mock viva is beginning and asking the candidate to ' +
      'briefly summarise their thesis contribution.',
  ]
  if (lastViva) {
    block.push(
      '',
      '## The last mock viva',
      lastViva,
      '',
      'After the opening summary, return to the weak answers listed above before ' +
        'covering new ground. Say you are returning to a point from last time, then ' +
        'ask about it in different words so a memorised answer is not enough. If the ' +
        'answer now holds up, say so briefly and move on. If the list is empty, start ' +
        'new ground. Never claim the candidate struggled with something not listed.',
    )
  }
  return block.join('\n')
}

const VIVA_NOTES_PROMPT =
  'You are the note-taker for a PhD student\'s mock viva. In the transcript, ' +
  '"StudyBuddy" is the examiner. Output plain markdown with these sections: ' +
  '**Covered**, **Weak answers**, **Now solid**. Under **Weak answers**, list at most 5 ' +
  'questions the student did not answer convincingly, most important first, each with ' +
  'what was missing. If notes from the previous mock viva are given, carry over every weak ' +
  'answer that was not asked again or is still weak, and move one to **Now solid** only ' +
  'if this transcript shows a convincing answer. Write "None" for an empty section. ' +
  'Judge answers only by what the student says in the transcript. Under 250 words total.'

const STUDY_NOTES_PROMPT =
  'You are a concise note-taker summarising a PhD student study session. ' +
  'Output plain markdown with these sections: **Worked on**, **Key decisions**, ' +
  '**Open questions**, **Next steps**. Be specific, under 200 words total.'

export function buildNotesPrompt(mode: CallMode): string {
  return mode === 'viva' ? VIVA_NOTES_PROMPT : STUDY_NOTES_PROMPT
}
