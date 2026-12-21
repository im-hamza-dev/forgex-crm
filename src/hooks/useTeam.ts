'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchClient } from '@/lib/api/fetch-client'
import type {
  TeamMember,
  PendingInvite,
  ClientAccount,
} from '@/server/team/team.server'

type ApiData<T> = { data: T }

const QUERY_KEY = {
  members: ['team', 'members'] as const,
  pending: ['team', 'pending'] as const,
  clients: ['team', 'clients'] as const,
}

export function useTeamMembers() {
  return useQuery({
    queryKey: QUERY_KEY.members,
    queryFn: async () => {
      const res = await fetchClient<ApiData<TeamMember[]>>('/api/team')
      return res.data ?? []
    },
    staleTime: 30_000,
  })
}

export function usePendingInvites() {
  return useQuery({
    queryKey: QUERY_KEY.pending,
    queryFn: async () => {
      const res = await fetchClient<ApiData<PendingInvite[]>>(
        '/api/team?view=pending',
      )
      return res.data ?? []
    },
    staleTime: 30_000,
  })
}

export function useClients() {
  return useQuery({
    queryKey: QUERY_KEY.clients,
    queryFn: async () => {
      const res = await fetchClient<ApiData<ClientAccount[]>>(
        '/api/team?view=clients',
      )
      return res.data ?? []
    },
    staleTime: 30_000,
  })
}

export function useTeamActions() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['team'] })
  }

  const updateRole = useMutation({
    mutationFn: ({
      id,
      role,
    }: {
      id: string
      role: 'admin' | 'manager' | 'member'
    }) =>
      fetchClient(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'update_role', role }),
      }),
    onSuccess: () => invalidate(),
  })

  const deactivate = useMutation({
    mutationFn: ({ id, reassignTo }: { id: string; reassignTo: string }) =>
      fetchClient(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'deactivate', reassign_to: reassignTo }),
      }),
    onSuccess: () => invalidate(),
  })

  const resendInvite = useMutation({
    mutationFn: (id: string) =>
      fetchClient(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'resend_invite' }),
      }),
    onSuccess: () => invalidate(),
  })

  const reactivate = useMutation({
    mutationFn: (id: string) =>
      fetchClient(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reactivate' }),
      }),
    onSuccess: () => invalidate(),
  })

  const cancelInvite = useMutation({
    mutationFn: (id: string) =>
      fetchClient(`/api/team/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel_invite' }),
      }),
    onSuccess: () => invalidate(),
  })

  const revokeClient = useMutation({
    mutationFn: (id: string) =>
      fetchClient(`/api/team/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'revoke' }),
      }),
    onSuccess: () => invalidate(),
  })

  const reinstateClient = useMutation({
    mutationFn: (id: string) =>
      fetchClient(`/api/team/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reinstate' }),
      }),
    onSuccess: () => invalidate(),
  })

  return {
    updateRole,
    deactivate,
    reactivate,
    cancelInvite,
    resendInvite,
    revokeClient,
    reinstateClient,
  }
}
