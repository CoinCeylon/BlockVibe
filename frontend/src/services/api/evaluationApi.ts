import { apiClient } from './apiClient'
import { createEvaluationApi } from './evaluationApiCore'

export { assertBuyerEvaluationAccess, createEvaluationApi } from './evaluationApiCore'
export const evaluationApi = createEvaluationApi(apiClient)
