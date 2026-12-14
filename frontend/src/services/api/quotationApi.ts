import { apiClient } from './apiClient'
import { createQuotationApi } from './quotationApiCore'

export { createQuotationApi }
export const quotationApi = createQuotationApi(apiClient)
