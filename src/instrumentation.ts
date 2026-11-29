export async function register() {
  if (process.env.NEXT_RUNTIME==='nodejs' && process.env.NEXT_PHASE!=='phase-production-build') {
    const {env} = await import('./lib/env')
    try { env() } catch (err) {
      process.stderr.write((err as Error).message+'\n')
      process.exit(1)
    }
  }
}
