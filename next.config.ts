import type {NextConfig} from 'next'
import {resolve} from 'node:path'

const config: NextConfig = {
  output: 'standalone',
  agentRules: false,
  poweredByHeader: false,
  serverExternalPackages: ['@prisma/client', 'pg', 'sharp', 'pino', 'pdfjs-dist'],
  turbopack: {root: resolve(process.cwd())},
  experimental: {cpus: 1, webpackMemoryOptimizations: true},
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'Referrer-Policy', value: 'same-origin'},
        {key: 'Permissions-Policy', value: 'microphone=(), geolocation=(), payment=()'},
      ],
    }]
  },
}
export default config
