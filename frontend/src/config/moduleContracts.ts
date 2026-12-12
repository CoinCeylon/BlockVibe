import type { IntegrationModuleKey } from '../types/integration'

export interface ModuleIntegrationContract {
  key: IntegrationModuleKey
  label: string
  /**
   * Confirmed REST/RPC path or health path when published by the module owner.
   * Remains null until teammate files/documentation confirm exact paths and schemas.
   */
  confirmedHealthPath: string | null
  contractConfirmed: boolean
  missingContractNote: string
}

export const MODULE_CONTRACTS: Record<
  IntegrationModuleKey,
  ModuleIntegrationContract
> = {
  backend: {
    key: 'backend',
    label: 'FastAPI Backend (Auth + Tenders/Publication Status + Quotation Drafts/Edit)',
    confirmedHealthPath: '/auth/me',
    contractConfirmed: true,
    missingContractNote:
      'Auth, Tender Drafts, read-only Publication Status (GET /tenders/{id}/publication), and Supplier Quotation Draft create/read/edit/PDF documents/AI extraction/confirmation (POST/GET/PATCH /quotations, /documents, /extract, /confirm) confirmed; proposed sealed bid submission (POST /quotations/{id}/submit, GET /quotations/{id}/submission) remains disabled by default (VITE_ENABLE_BID_SUBMISSION=false) pending backend confirmation, alongside publication execution, Midnight, and Cardano APIs.',
  },
  ai: {
    key: 'ai',
    label: 'AI Document Analysis',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Supplier quotation PDF extraction runs via FastAPI POST /quotations/{id}/documents/{doc_id}/extract; buyer-side batch AI analysis and comparison APIs remain pending.',
  },
  midnight: {
    key: 'midnight',
    label: 'Midnight ZK Verification',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting Compact contract deployment, commitment serialization, and proof submission flow in blockchain/midnight/.',
  },
  cardano: {
    key: 'cardano',
    label: 'Cardano Escrow & Preprod',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting Aiken validator address, datum/redeemer schema, and transaction builder endpoints in blockchain/cardano/.',
  },
}

/**
 * Joins an API relative path cleanly to base URL without duplicating `/api/v1`.
 */
export function normalizeEndpointPathWithBase(
  path: string,
  baseUrl: string,
): string {
  const trimmed = path.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const normalizedBase = baseUrl.replace(/\/+$/, '')
  if (
    normalizedBase.endsWith('/api/v1') &&
    (trimmed === '/api/v1' || trimmed.startsWith('/api/v1/'))
  ) {
    return trimmed.slice('/api/v1'.length) || '/'
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`
}
