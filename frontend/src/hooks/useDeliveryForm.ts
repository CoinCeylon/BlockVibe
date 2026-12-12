import { useCallback, useEffect, useState } from 'react'
import { buildDeliveredItemsFromContract } from '../data/mockDeliveries'
import {
  type ContractDeliveryContext,
  createDeliveryDraft,
  getContractDeliveryPrepContext,
  submitDelivery,
} from '../services/deliveryService'
import type {
  DeliveredItemRecord,
  DeliveryEvidenceMetadata,
  DeliveryRecord,
} from '../types/delivery'
import {
  validateDeliveredItemsStep,
  validateDeliveryInfoStep,
} from '../utils/deliveryValidation'
import { isIntegrationMode } from '../config/featureFlags'
import { useAuth } from './useAuth'

export type DeliveryFormStep = 1 | 2 | 3 | 4 | 5

export function useDeliveryForm(contractId: string | undefined) {
  const { user } = useAuth()
  const integrationMode = isIntegrationMode()
  const supplierId = user?.id
  const actorName = user?.fullName || 'Supplier Representative'

  const [context, setContext] = useState<ContractDeliveryContext | null>(null)
  const [step, setStep] = useState<DeliveryFormStep>(1)
  const [items, setItems] = useState<DeliveredItemRecord[]>([])
  const [actualDeliveryDate, setActualDeliveryDate] = useState<string>(
    () => new Date().toISOString().slice(0, 10),
  )
  const [deliveryLocation, setDeliveryLocation] = useState<string>('')
  const [deliveryMethod, setDeliveryMethod] = useState<string>('')
  const [deliveryContactPerson, setDeliveryContactPerson] = useState<string>('')
  const [deliveryReference, setDeliveryReference] = useState<string>('')
  const [trackingReference, setTrackingReference] = useState<string>('')
  const [additionalNotes, setAdditionalNotes] = useState<string>('')
  const [evidence, setEvidence] = useState<DeliveryEvidenceMetadata[]>([])

  const [isLoading, setIsLoading] = useState<boolean>(
    !integrationMode && Boolean(contractId && supplierId),
  )
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedRecord, setSubmittedRecord] = useState<DeliveryRecord | null>(
    null,
  )

  useEffect(() => {
    if (integrationMode || !contractId || !supplierId) return
    let active = true
    getContractDeliveryPrepContext(contractId, supplierId)
      .then((ctx) => {
        if (!active) return
        setContext(ctx)
        if (!ctx || ctx.accessDenied) return
        const existing = ctx.existingDelivery
        if (existing) {
          setItems(existing.items.map((i) => ({ ...i })))
          setActualDeliveryDate(
            existing.actualDeliveryDate ??
              new Date().toISOString().slice(0, 10),
          )
          setDeliveryLocation(existing.deliveryLocation)
          setDeliveryMethod(existing.deliveryMethod)
          setDeliveryContactPerson(existing.deliveryContactPerson)
          setDeliveryReference(existing.deliveryReference)
          setTrackingReference(existing.trackingReference)
          setAdditionalNotes(existing.additionalNotes)
          setEvidence(existing.evidence.map((ev) => ({ ...ev })))
        } else {
          setItems(
            buildDeliveredItemsFromContract(ctx.tender, ctx.winningQuote),
          )
          setDeliveryLocation(ctx.tender.deliveryLocation)
          setDeliveryMethod(ctx.winningQuote.deliveryTerms.deliveryMethod)
          setDeliveryContactPerson(ctx.winningQuote.supplierInfo.contactPerson)
          setDeliveryReference(`DEL-${ctx.tender.reference}`)
        }
      })
      .catch((err) => {
        if (active) {
          setSubmitError(
            err instanceof Error
              ? err.message
              : 'Unable to load contract details for delivery.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [contractId, integrationMode, supplierId])

  const goToStep = useCallback(
    (nextStep: DeliveryFormStep) => {
      setFieldErrors({})
      setSubmitError(null)

      if (nextStep > 2 && step === 2) {
        const errs = validateDeliveredItemsStep(items)
        if (Object.keys(errs).length > 0) {
          setFieldErrors(errs)
          return false
        }
      }
      if (nextStep > 3 && step === 3) {
        const errs = validateDeliveryInfoStep({
          actualDeliveryDate,
          deliveryLocation,
          deliveryMethod,
          deliveryContactPerson,
          deliveryReference,
        })
        if (Object.keys(errs).length > 0) {
          setFieldErrors(errs)
          return false
        }
      }
      setStep(nextStep)
      return true
    },
    [
      step,
      items,
      actualDeliveryDate,
      deliveryLocation,
      deliveryMethod,
      deliveryContactPerson,
      deliveryReference,
    ],
  )

  const handleSaveDraft = useCallback(async () => {
    if (!contractId || !supplierId) return null
    setIsSaving(true)
    setSubmitError(null)
    try {
      const saved = await createDeliveryDraft(
        {
          contractId,
          supplierId,
          actualDeliveryDate,
          deliveryLocation,
          deliveryMethod,
          deliveryContactPerson,
          deliveryReference,
          trackingReference,
          additionalNotes,
          items,
          evidence,
        },
        actorName,
      )
      return saved
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save delivery draft.',
      )
      return null
    } finally {
      setIsSaving(false)
    }
  }, [
    contractId,
    supplierId,
    actualDeliveryDate,
    deliveryLocation,
    deliveryMethod,
    deliveryContactPerson,
    deliveryReference,
    trackingReference,
    additionalNotes,
    items,
    evidence,
    actorName,
  ])

  const handleSubmitDelivery = useCallback(async () => {
    if (!contractId || !supplierId) return null
    setIsSaving(true)
    setSubmitError(null)
    try {
      const submitted = await submitDelivery(
        {
          contractId,
          supplierId,
          actualDeliveryDate,
          deliveryLocation,
          deliveryMethod,
          deliveryContactPerson,
          deliveryReference,
          trackingReference,
          additionalNotes,
          items,
          evidence,
        },
        actorName,
      )
      setSubmittedRecord(submitted)
      return submitted
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit delivery.',
      )
      return null
    } finally {
      setIsSaving(false)
    }
  }, [
    contractId,
    supplierId,
    actualDeliveryDate,
    deliveryLocation,
    deliveryMethod,
    deliveryContactPerson,
    deliveryReference,
    trackingReference,
    additionalNotes,
    items,
    evidence,
    actorName,
  ])

  return {
    context,
    step,
    setStep,
    goToStep,
    items,
    setItems,
    actualDeliveryDate,
    setActualDeliveryDate,
    deliveryLocation,
    setDeliveryLocation,
    deliveryMethod,
    setDeliveryMethod,
    deliveryContactPerson,
    setDeliveryContactPerson,
    deliveryReference,
    setDeliveryReference,
    trackingReference,
    setTrackingReference,
    additionalNotes,
    setAdditionalNotes,
    evidence,
    setEvidence,
    isLoading,
    isSaving,
    fieldErrors,
    submitError,
    setSubmitError,
    submittedRecord,
    handleSaveDraft,
    handleSubmitDelivery,
  }
}
