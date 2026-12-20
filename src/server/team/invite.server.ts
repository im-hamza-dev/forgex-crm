import { createServiceClient } from '@/lib/supabase/service'
import { requireRole } from '@/server/shared/require-session'
import { ENV } from '@/constants/env'
import { ROUTES } from '@/constants/routes'
import type { TeamRole } from '@/constants/roles'

interface InviteTeamMemberParams {
  email: string
  full_name: string
  role: Exclude<TeamRole, 'client'>
}

export async function inviteTeamMember(params: InviteTeamMemberParams) {
  await requireRole(['admin'])

  const supabase = createServiceClient()

  const { data, error } = await supabase.auth.admin.inviteUserByEmail(
    params.email,
    {
      data: {
        full_name: params.full_name,
        invited_role: params.role,
      },
      redirectTo: `${ENV.APP_URL}${ROUTES.ACCEPT_INVITE}`,
    },
  )

  if (error) throw new Error(error.message)

  return data
}

export async function resendTeamInvite(userId: string) {
  await requireRole(['admin'])
  const supabase = createServiceClient()
  const { data: userData, error: lookupError } =
    await supabase.auth.admin.getUserById(userId)
  if (lookupError || !userData.user?.email) {
    throw new Error(lookupError?.message ?? 'Invite not found')
  }
  const metadata = userData.user.user_metadata as Record<string, unknown>
  const { error } = await supabase.auth.admin.inviteUserByEmail(
    userData.user.email,
    {
      data: {
        full_name:
          typeof metadata.full_name === 'string' ? metadata.full_name : '',
        invited_role:
          typeof metadata.invited_role === 'string'
            ? metadata.invited_role
            : 'member',
      },
      redirectTo: `${ENV.APP_URL}${ROUTES.ACCEPT_INVITE}`,
    },
  )
  if (error) throw new Error(error.message)
}
