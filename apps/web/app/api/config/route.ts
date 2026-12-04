// Public endpoint — tells the client which server-side services are configured.
// No secrets are exposed; only boolean flags.
export async function GET() {
  return Response.json({
    hasOpenAI: !!process.env.OPENAI_API_KEY,
    hasClerk: !!process.env.CLERK_SECRET_KEY,
  })
}
