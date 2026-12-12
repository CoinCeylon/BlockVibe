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
      'Auth, Tender Drafts, Publication Status (GET/POST /tenders/{id}/publication|publish), Quotation Draft create/read/edit/PDF documents/AI extraction/confirmation, and Sealed Bid Submission (POST /quotations/{id}/submit, GET /quotations/{id}/submission — confirmed contract, gated behind VITE_ENABLE_BID_SUBMISSION=false until the coordinated integration session) are confirmed; proposed Tender Closure (POST /tenders/{id}/close, GET /tenders/{id}/closure — gated behind VITE_ENABLE_TENDER_CLOSURE=false), proposed Tender Evaluation (POST /tenders/{id}/evaluate, GET /tenders/{id}/evaluation — gated behind VITE_ENABLE_TENDER_EVALUATION=false), proposed Contract Award (POST /tenders/{id}/award, GET /tenders/{id}/contract, GET /contracts/{id} — gated behind VITE_ENABLE_CONTRACT_AWARD=false), proposed Delivery & Inspection (POST/GET /contracts/{id}/deliveries, POST /deliveries/{id}/inspect, GET /deliveries/{id}/inspection — gated behind VITE_ENABLE_DELIVERY_INTEGRATION=false), proposed Auditor Oversight (GET /auditor/tenders/{id}/records, GET /auditor/tenders/{id}/events — gated behind VITE_ENABLE_AUDITOR_INTEGRATION=false), Midnight ZK, and Cardano Escrow APIs remain pending backend confirmation.',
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
      'Proposed tender-level verification endpoints (POST /tenders/{id}/verification, GET /tenders/{id}/verification — gated behind VITE_ENABLE_MIDNIGHT_VERIFICATION=false) await backend & Compact contract confirmation; proof commitment serialization and Midnight network verification remain pending blockchain/midnight/.',
  },
  cardano: {
    key: 'cardano',
    label: 'Cardano Escrow & Preprod',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Proposed Cardano escrow endpoints (POST /contracts/{id}/escrow/lock|release|refund, GET /contracts/{id}/escrow — gated behind VITE_ENABLE_ESCROW_INTEGRATION=false) await backend & Aiken validator confirmation in blockchain/cardano/.',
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
