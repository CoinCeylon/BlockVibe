import type {
  TenderCancelRequestDto,
  TenderCreateRequestDto,
  TenderDetailResponseDto,
  TenderListQueryParams,
  TenderSummaryResponseDto,
  TenderUpdateRequestDto,
} from '../../types/tenderApi'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Backend Tenders'

export function createTenderApi(
  client: Pick<HttpClientInstance, 'get' | 'post' | 'patch'>,
) {
  return {
    createDraft(
      payload: TenderCreateRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.post<TenderDetailResponseDto, TenderCreateRequestDto>(
        '/tenders',
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    listTenders(
      query: TenderListQueryParams = {},
      signal?: AbortSignal,
    ): Promise<TenderSummaryResponseDto[]> {
      const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)))
      const offset = Math.max(0, Math.trunc(query.offset ?? 0))

      return client.get<TenderSummaryResponseDto[]>(
        '/tenders',
        {
          signal,
          includeOrganizationHeader: true,
          params: { limit, offset },
        },
        MODULE_NAME,
      )
    },

    getTenderById(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.get<TenderDetailResponseDto>(
        `/tenders/${encodeURIComponent(tenderId)}`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    updateDraft(
      tenderId: string,
      payload: TenderUpdateRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.patch<TenderDetailResponseDto, TenderUpdateRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    cancelDraft(
      tenderId: string,
      payload: TenderCancelRequestDto,
      signal?: AbortSignal,
    ): Promise<TenderDetailResponseDto> {
      return client.post<TenderDetailResponseDto, TenderCancelRequestDto>(
        `/tenders/${encodeURIComponent(tenderId)}/cancel`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },
  }
}
