import type {
  DeliveredItemRecord,
  DeliveryRecord,
} from '../types/delivery'
import type { DeliveryInspectionRecord } from '../types/inspection'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import type { EscrowRecord } from '../types/escrow'

export function buildDeliveryReferenceFromTender(tenderReference: string): string {
  return `DEL-${tenderReference}`
}

export function buildDeliveredItemsFromContract(
  tender: Tender,
  winningQuote: QuotationRecord,
): DeliveredItemRecord[] {
  return tender.items.map((tenderItem) => {
    const quotedItem = winningQuote.items.find(
      (qItem) => qItem.tenderItemId === tenderItem.id,
    )
    return {
      tenderItemId: tenderItem.id,
      requiredProductName: tenderItem.name,
      requiredQuantity: tenderItem.quantity,
      unit: tenderItem.unit,
      requiredSpecs: tenderItem.technicalSpecifications,
      requiredMinimumWarranty: tenderItem.minimumWarranty,
      offeredProductName: quotedItem?.offeredProduct ?? tenderItem.name,
      offeredBrand: quotedItem?.brand ?? '',
      offeredModel: quotedItem?.model ?? '',
      deliveredProductName: quotedItem?.offeredProduct ?? tenderItem.name,
      deliveredBrandAndModel: [quotedItem?.brand, quotedItem?.model]
        .filter(Boolean)
        .join(' '),
      deliveredQuantity: tenderItem.quantity,
      serialNumbers: '',
      deliveredSpecs:
        quotedItem?.technicalSpecifications ??
        tenderItem.technicalSpecifications,
      warrantyDuration:
        quotedItem?.warrantyPeriod ?? winningQuote.deliveryTerms.warrantyDetails,
      itemCondition: 'New / Mint',
      deliveryNotes: '',
    }
  })
}

export function createAwaitingPreparationDelivery(params: {
  tender: Tender
  winningQuote: QuotationRecord
  escrow: EscrowRecord | null
  awardedAt: string
}): DeliveryRecord {
  const { tender, winningQuote, escrow, awardedAt } = params
  return {
    id: `delivery-${tender.id}`,
    deliveryReference: buildDeliveryReferenceFromTender(tender.reference),
    contractId: tender.id,
    contractReference: `CTR-${tender.reference}`,
    tenderId: tender.id,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    quotationId: winningQuote.id,
    quotationReference: winningQuote.quotationReference,
    buyerId: 'demo-buyer-001',
    buyerName: tender.contactPerson || 'Nadia Perera',
    purchasingOrganization: tender.organizationName,
    supplierId: winningQuote.supplierId,
    supplierName: winningQuote.supplierInfo.organizationName,
    expectedDeliveryDate: winningQuote.deliveryTerms.proposedDeliveryDate,
    actualDeliveryDate: null,
    deliveryLocation: tender.deliveryLocation,
    deliveryMethod: winningQuote.deliveryTerms.deliveryMethod,
    deliveryContactPerson: winningQuote.supplierInfo.contactPerson,
    trackingReference: '',
    additionalNotes: '',
    items: buildDeliveredItemsFromContract(tender, winningQuote),
    evidence: [],
    status: 'Awaiting Preparation',
    escrowId: escrow?.id ?? null,
    paymentStatus: escrow?.status ?? 'Awaiting Funding',
    hasPartialQuantityWarning: false,
    submissionCount: 0,
    submittedAt: null,
    inspectedAt: null,
    acceptedAt: null,
    acceptedBy: null,
    rejectedAt: null,
    rejectionReason: null,
    correctiveActionRequest: null,
    createdAt: awardedAt,
    updatedAt: awardedAt,
  }
}

export const INITIAL_MOCK_DELIVERIES: DeliveryRecord[] = [
  {
    id: 'delivery-tender-ft-2026-004',
    deliveryReference: 'DEL-FT-2026-004',
    contractId: 'tender-ft-2026-004',
    contractReference: 'CTR-FT-2026-004',
    tenderId: 'tender-ft-2026-004',
    tenderReference: 'FT-2026-004',
    tenderTitle: 'Lecture Hall Ergonomic Seating & Desks',
    quotationId: 'quot-004-1',
    quotationReference: 'QT-2026-008',
    buyerId: 'demo-buyer-001',
    buyerName: 'Nadia Perera',
    purchasingOrganization: 'Demo University',
    supplierId: 'demo-supplier-001',
    supplierName: 'Apex Scientific & Systems (Pvt) Ltd',
    expectedDeliveryDate: '2026-10-12',
    actualDeliveryDate: '2026-10-11',
    deliveryLocation: 'Lecture Block C, Ground Floor',
    deliveryMethod: 'Direct Delivery & Assembly',
    deliveryContactPerson: 'Kasun Silva',
    trackingReference: 'TRK-APEX-004',
    additionalNotes: 'Assembled on-site and old packaging cleared.',
    items: [
      {
        tenderItemId: 'item-004-1',
        requiredProductName: 'Ergonomic Mesh Task Chair',
        requiredQuantity: 60,
        unit: 'Units',
        requiredSpecs: 'Breathable mesh back, steel base, 120kg load rating.',
        requiredMinimumWarranty: '2 years structural warranty',
        offeredProductName: 'ErgoMesh Pro Lecture Chair',
        offeredBrand: 'Apex Seating',
        offeredModel: 'EM-200',
        deliveredProductName: 'ErgoMesh Pro Lecture Chair',
        deliveredBrandAndModel: 'Apex Seating EM-200',
        deliveredQuantity: 60,
        serialNumbers: 'EM200-001 to EM200-060',
        deliveredSpecs: 'Breathable mesh back, steel base, 120kg rated',
        warrantyDuration: '2 years',
        itemCondition: 'New / Mint',
        deliveryNotes: 'All 60 chairs assembled and positioned in Lecture Block C.',
      },
    ],
    evidence: [
      {
        id: 'ev-004-1',
        category: 'Delivery Note',
        fileName: 'DEL-FT-2026-004_Signed_Handover.pdf',
        fileSizeBytes: 245760,
        fileType: 'application/pdf',
        selectedInSessionOnly: false,
        addedAt: '2026-10-11T10:30:00Z',
        note: 'Synthetic metadata record for completed demo delivery.',
      },
      {
        id: 'ev-004-2',
        category: 'Warranty Certificate',
        fileName: 'ErgoMesh_2Year_Warranty.pdf',
        fileSizeBytes: 180400,
        fileType: 'application/pdf',
        selectedInSessionOnly: false,
        addedAt: '2026-10-11T10:31:00Z',
      },
    ],
    status: 'Completed',
    escrowId: 'escrow-ft-2026-004',
    paymentStatus: 'Released',
    hasPartialQuantityWarning: false,
    submissionCount: 1,
    submittedAt: '2026-10-11T10:35:00Z',
    inspectedAt: '2026-10-12T09:15:00Z',
    acceptedAt: '2026-10-12T11:20:00Z',
    acceptedBy: 'Nadia Perera (Buyer Demo)',
    rejectedAt: null,
    rejectionReason: null,
    correctiveActionRequest: null,
    createdAt: '2026-09-28T09:00:00Z',
    updatedAt: '2026-10-16T15:20:00Z',
  },
]

export const INITIAL_MOCK_INSPECTIONS: DeliveryInspectionRecord[] = [
  {
    id: 'insp-ft-2026-004',
    deliveryId: 'delivery-tender-ft-2026-004',
    deliveryReference: 'DEL-FT-2026-004',
    contractReference: 'CTR-FT-2026-004',
    tenderId: 'tender-ft-2026-004',
    tenderReference: 'FT-2026-004',
    inspectorName: 'Nadia Perera',
    status: 'Completed - Passed',
    checks: [
      {
        key: 'correct_product',
        label: 'Correct Product Delivered',
        mandatory: true,
        requiredBaseline: 'Ergonomic Mesh Task Chair (60 Units)',
        offeredCommitment: 'ErgoMesh Pro Lecture Chair',
        deliveredObservation: 'ErgoMesh Pro Lecture Chair',
        status: 'Passed',
        notes: 'Verified model matches awarded offer.',
      },
      {
        key: 'brand_and_model',
        label: 'Correct Brand & Model',
        mandatory: true,
        requiredBaseline: 'Apex Seating EM-200',
        offeredCommitment: 'Apex Seating EM-200',
        deliveredObservation: 'Apex Seating EM-200',
        status: 'Passed',
        notes: '',
      },
      {
        key: 'quantity',
        label: 'Delivered Quantity Match',
        mandatory: true,
        requiredBaseline: '60 Units',
        offeredCommitment: '60 Units',
        deliveredObservation: '60 Units',
        status: 'Passed',
        notes: 'Full quantity counted in Lecture Block C.',
      },
      {
        key: 'technical_specs',
        label: 'Technical Specification Compliance',
        mandatory: true,
        requiredBaseline: 'Breathable mesh back, steel base, 120kg load rating.',
        offeredCommitment: 'Breathable mesh back, steel base, 120kg rated',
        deliveredObservation: 'Breathable mesh back, steel base, 120kg rated',
        status: 'Passed',
        notes: '',
      },
      {
        key: 'physical_condition',
        label: 'Physical Condition Inspection',
        mandatory: true,
        requiredBaseline: 'New, undamaged',
        offeredCommitment: 'New / Mint',
        deliveredObservation: 'New / Mint',
        status: 'Passed',
        notes: '',
      },
      {
        key: 'warranty_compliance',
        label: 'Warranty Certificate & Duration',
        mandatory: true,
        requiredBaseline: '2 years structural warranty',
        offeredCommitment: '2 years',
        deliveredObservation: '2 years',
        status: 'Passed',
        notes: '',
      },
      {
        key: 'delivery_documentation',
        label: 'Supporting Handover Documentation',
        mandatory: true,
        requiredBaseline: 'Signed delivery note & warranty documentation',
        offeredCommitment: 'Handover package attached',
        deliveredObservation: '2 supporting file(s) provided',
        status: 'Passed',
        notes: '',
      },
      {
        key: 'delivery_date',
        label: 'Delivery Schedule Compliance',
        mandatory: false,
        requiredBaseline: 'Expected by 2026-10-12',
        offeredCommitment: 'Expected by 2026-10-12',
        deliveredObservation: '2026-10-11',
        status: 'Passed',
        notes: 'Delivered one day ahead of deadline.',
      },
      {
        key: 'additional_requirements',
        label: 'Additional Mandatory Tender Conditions',
        mandatory: false,
        requiredBaseline: 'On-site assembly included',
        offeredCommitment: 'Lecture Block C, Ground Floor',
        deliveredObservation: 'EM200-001 to EM200-060',
        status: 'Passed',
        notes: 'Packaging removed.',
      },
    ],
    flags: [],
    overallSummary: 'All 60 ergonomic chairs inspected, assembled, and accepted.',
    clarificationNote: null,
    startedAt: '2026-10-12T09:15:00Z',
    completedAt: '2026-10-12T11:20:00Z',
    updatedAt: '2026-10-12T11:20:00Z',
  },
]
