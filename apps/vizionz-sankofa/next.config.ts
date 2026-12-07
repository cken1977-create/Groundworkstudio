import type { NextConfig } from 'next'

const config: NextConfig = {
  transpilePackages: ['@yakini/ui', '@yakini/database', '@yakini/config'],
  serverExternalPackages: ['tiktoken', 'pdf-parse', 'mammoth', 'xlsx'],
  outputFileTracingIncludes: {
    '/admin/participants/[id]/forms/[formId]/export/route': [
      './private/housing-nm/blanks/**/*',
      './public/vizionz-sankofa-original-logo.png',
    ],
  },
}

export default config
