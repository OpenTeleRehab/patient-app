import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Transfer, TransferInput } from '@/types/transfer';

export const transferApi = api.injectEndpoints({
  endpoints: (build) => ({
    getTransfers: build.query<Transfer[], void>({
      query: () => '/transfer',
      transformResponse: (response: ApiResponse<Transfer[]>) => response.data,
      providesTags: ['Transfer'],
    }),
    createTransfer: build.mutation<void, TransferInput>({
      query: (body) => ({ url: '/transfer', method: 'POST', body }),
      invalidatesTags: ['Transfer'],
      extraOptions: { showLoading: true, showError: true },
    }),
    // Accept and decline are GET requests on the backend
    acceptTransfer: build.mutation<void, Pick<Transfer, 'id' | 'patient_id'>>({
      query: ({ id, patient_id }) => ({
        url: `/transfer/accept/${id}`,
        params: { transfer_id: id, patient_id },
      }),
      // The accepted patient joins the health worker's list
      invalidatesTags: ['Transfer', { type: 'Patient', id: 'LIST' }],
      extraOptions: { showLoading: true, showError: true },
    }),
    declineTransfer: build.mutation<void, Pick<Transfer, 'id'>>({
      query: ({ id }) => `/transfer/decline/${id}`,
      invalidatesTags: ['Transfer', { type: 'Patient', id: 'LIST' }],
      extraOptions: { showLoading: true, showError: true },
    }),
  }),
});

export const {
  useGetTransfersQuery,
  useCreateTransferMutation,
  useAcceptTransferMutation,
  useDeclineTransferMutation,
} = transferApi;
