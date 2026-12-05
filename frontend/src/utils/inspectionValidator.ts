import type { DeliveryRecord } from '../types/delivery'
import type {
  DeliveryInspectionRecord,
  InspectionCheckItem,
  InspectionCompletionValidation,
} from '../types/inspection'

export function createDefaultInspectionChecks(
  delivery: DeliveryRecord,
): InspectionCheckItem[] {
  const firstItem = delivery.items[0]
  const totalRequired = delivery.items.reduce(
    (sum, i) => sum + i.requiredQuantity,
    0,
  )
  const totalDelivered = delivery.items.reduce(
    (sum, i) => sum + i.deliveredQuantity,
    0,
  )

  return [
    {
      key: 'correct_product',
      label: 'Correct Product Delivered',
      mandatory: true,
      requiredBaseline: delivery.items
        .map((i) => `${i.requiredProductName} (${i.requiredQuantity} ${i.unit})`)
        .join('; '),
      offeredCommitment: delivery.items
        .map((i) => i.offeredProductName)
        .join('; '),
      deliveredObservation: delivery.items
        .map((i) => i.deliveredProductName)
        .join('; '),
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'brand_and_model',
      label: 'Correct Brand & Model',
      mandatory: true,
      requiredBaseline: delivery.items
        .map((i) => `${i.offeredBrand} ${i.offeredModel}`.trim())
        .join('; '),
      offeredCommitment: delivery.items
        .map((i) => `${i.offeredBrand} ${i.offeredModel}`.trim())
        .join('; '),
      deliveredObservation: delivery.items
        .map((i) => i.deliveredBrandAndModel)
        .join('; '),
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'quantity',
      label: 'Delivered Quantity Match',
      mandatory: true,
      requiredBaseline: `${totalRequired} ${firstItem?.unit ?? 'Units'}`,
      offeredCommitment: `${totalRequired} ${firstItem?.unit ?? 'Units'}`,
      deliveredObservation: `${totalDelivered} ${firstItem?.unit ?? 'Units'}`,
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'technical_specs',
      label: 'Technical Specification Compliance',
      mandatory: true,
      requiredBaseline: delivery.items.map((i) => i.requiredSpecs).join('; '),
      offeredCommitment: firstItem?.deliveredSpecs || 'As quoted',
      deliveredObservation: delivery.items
        .map((i) => i.deliveredSpecs)
        .join('; '),
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'physical_condition',
      label: 'Physical Condition Inspection',
      mandatory: true,
      requiredBaseline: 'New, undamaged, ready for institutional deployment',
      offeredCommitment: 'Brand-new units in sealed packaging',
      deliveredObservation: delivery.items
        .map((i) => i.itemCondition)
        .join('; '),
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'warranty_compliance',
      label: 'Warranty Certificate & Duration',
      mandatory: true,
      requiredBaseline: delivery.items
        .map((i) => i.requiredMinimumWarranty)
        .join('; '),
      offeredCommitment: delivery.items
        .map((i) => i.warrantyDuration)
        .join('; '),
      deliveredObservation: delivery.items
        .map((i) => i.warrantyDuration)
        .join('; '),
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'delivery_documentation',
      label: 'Supporting Handover Documentation',
      mandatory: true,
      requiredBaseline: 'Signed delivery note & warranty documentation',
      offeredCommitment: 'Handover package attached',
      deliveredObservation:
        delivery.evidence.length > 0
          ? `${delivery.evidence.length} supporting file(s) provided`
          : 'No supporting evidence attached',
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'delivery_date',
      label: 'Delivery Schedule Compliance',
      mandatory: false,
      requiredBaseline: `Expected by ${delivery.expectedDeliveryDate}`,
      offeredCommitment: `Expected by ${delivery.expectedDeliveryDate}`,
      deliveredObservation:
        delivery.actualDeliveryDate ?? 'Delivery date pending',
      status: 'Not Inspected',
      notes: '',
    },
    {
      key: 'additional_requirements',
      label: 'Additional Mandatory Tender Conditions',
      mandatory: false,
      requiredBaseline: 'Serial numbers & delivery destination verified',
      offeredCommitment: delivery.deliveryLocation,
      deliveredObservation:
        delivery.items.map((i) => i.serialNumbers || 'Not entered').join('; '),
      status: 'Not Applicable',
      notes: '',
    },
  ]
}

export function evaluateInspectionCompletion(
  delivery: DeliveryRecord | null,
  inspection: DeliveryInspectionRecord | null,
): InspectionCompletionValidation {
  if (!delivery || !inspection) {
    return {
      allMandatoryInspected: false,
      allMandatoryPassed: false,
      blockingIssues: ['Inspection record has not been created yet.'],
      canAccept: false,
    }
  }

  const blockingIssues: string[] = []
  let allMandatoryInspected = true
  let allMandatoryPassed = true

  for (const check of inspection.checks) {
    if (check.mandatory) {
      if (check.status === 'Not Inspected') {
        allMandatoryInspected = false
      }
      if (check.status === 'Failed' || check.status === 'Manual Review Required') {
        allMandatoryPassed = false
        blockingIssues.push(`${check.label}: ${check.status}`)
      } else if (check.status !== 'Passed' && check.status !== 'Not Applicable') {
        allMandatoryPassed = false
      }
    } else if (check.status === 'Failed') {
      blockingIssues.push(`${check.label}: Failed`)
    }
  }

  if (delivery.hasPartialQuantityWarning) {
    blockingIssues.push(
      'Partial quantity detected: delivered quantity is below contracted quantity.',
    )
  }

  if (inspection.flags.includes('Missing Products')) {
    blockingIssues.push('Flagged finding: Missing Products')
  }
  if (inspection.flags.includes('Damaged Products')) {
    blockingIssues.push('Flagged finding: Damaged Products')
  }
  if (inspection.flags.includes('Incorrect Specifications')) {
    blockingIssues.push('Flagged finding: Incorrect Specifications')
  }
  if (inspection.flags.includes('Clarification Requested')) {
    blockingIssues.push('Pending supplier clarification requested')
  }

  const canAccept =
    allMandatoryInspected &&
    allMandatoryPassed &&
    blockingIssues.length === 0 &&
    (delivery.status === 'Under Inspection' ||
      delivery.status === 'Awaiting Inspection')

  return {
    allMandatoryInspected,
    allMandatoryPassed,
    blockingIssues,
    canAccept,
  }
}
