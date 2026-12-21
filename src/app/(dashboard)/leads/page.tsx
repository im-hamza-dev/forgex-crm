'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { DashboardShell } from '@/components/layout'
import { Button, toast } from '@/components/ui'
import {
  LeadsKanban,
  LeadsToolbar,
  LeadsTable,
  ProspectsTable,
  LeadDrawer,
  NewLeadModal,
  type LeadsView,
} from '@/components/leads'
import { useAuth } from '@/hooks/useAuth'
import { useCreateLead, useDeleteLead, useLeads } from '@/hooks/useLeads'
import { createClient } from '@/lib/supabase/client'
import { canDeleteLead } from '@/lib/leads-permissions'
import type { Lead, LeadFilters } from '@/types/leads'
import Link from 'next/link'

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

const ASSIGNED_TO_PARAM = 'assigned_to'
const ASSIGNED_TO_STORAGE_KEY = 'forgex-leads-assigned-to'

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <DashboardShell title="Leads">
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-[280px] rounded-xl animate-pulse bg-[var(--color-surface-hover)] border border-[var(--color-border)]"
              />
            ))}
          </div>
        </DashboardShell>
      }
    >
      <LeadsPageContent />
    </Suspense>
  )
}

function LeadsPageContent() {
  const { profile } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [view, setView] = useState<LeadsView>('kanban')
  const [pipelineView, setPipelineView] = useState<'pipeline' | 'prospects'>(
    searchParams.get('view') === 'prospects' ? 'prospects' : 'pipeline',
  )
  const [page, setPage] = useState(1)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalStage, setModalStage] = useState('new_lead')
  const [searchQuery, setSearchQuery] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [assigneeOptions, setAssigneeOptions] = useState<
    { value: string; label: string }[]
  >([
    { value: '', label: 'All assignees' },
    { value: 'unassigned', label: 'Unassigned' },
  ])
  const assignedToFilter = searchParams.get(ASSIGNED_TO_PARAM) ?? ''

  const setAssignedToFilter = (value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value) params.set(ASSIGNED_TO_PARAM, value)
    else params.delete(ASSIGNED_TO_PARAM)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    try {
      if (value) localStorage.setItem(ASSIGNED_TO_STORAGE_KEY, value)
      else localStorage.removeItem(ASSIGNED_TO_STORAGE_KEY)
    } catch {
      /* ignore quota / private mode */
    }
  }

  useEffect(() => {
    try {
      if (assignedToFilter) {
        localStorage.setItem(ASSIGNED_TO_STORAGE_KEY, assignedToFilter)
      }
    } catch {
      /* ignore */
    }
  }, [assignedToFilter])

  useEffect(() => {
    if (searchParams.get(ASSIGNED_TO_PARAM)) return
    try {
      const stored = localStorage.getItem(ASSIGNED_TO_STORAGE_KEY)
      if (stored) setAssignedToFilter(stored)
    } catch {
      /* ignore */
    }
    // Restore once from localStorage when the URL has no assignee param.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const debouncedSearch = useDebouncedValue(searchQuery, 300)

  const filters: LeadFilters = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      stage: stageFilter || undefined,
      priority: priorityFilter || undefined,
      status: statusFilter || undefined,
      source: sourceFilter || undefined,
      assigned_to: assignedToFilter || undefined,
      view: pipelineView,
      page,
      pageSize: view === 'kanban' ? 200 : 50,
      batch: searchParams.get('batch') || undefined,
    }),
    [
      debouncedSearch,
      stageFilter,
      priorityFilter,
      statusFilter,
      sourceFilter,
      assignedToFilter,
      pipelineView,
      page,
      view,
      searchParams,
    ],
  )

  const hasActiveFilters = Boolean(
    searchQuery ||
      stageFilter ||
      priorityFilter ||
      statusFilter ||
      sourceFilter ||
      assignedToFilter,
  )

  useEffect(() => {
    const supabase = createClient()
    void supabase
      .from('profiles')
      .select('id, full_name')
      .eq('is_active', true)
      .neq('role', 'client')
      .order('full_name', { ascending: true })
      .then(({ data }) => {
        setAssigneeOptions([
          { value: '', label: 'All assignees' },
          { value: 'unassigned', label: 'Unassigned' },
          ...(data ?? []).map((p) => ({
            value: p.id,
            label: p.full_name ?? p.id,
          })),
        ])
      })
  }, [])

  const { data: leadsPage, isLoading, isError, error, refetch } =
    useLeads(filters)
  const leads = leadsPage?.data ?? []
  const total = leadsPage?.total ?? 0
  const createLead = useCreateLead()
  const deleteLead = useDeleteLead()
  const canSeeProspects =
    profile?.role === 'admin' || profile?.role === 'manager'

  const selectedLead =
    leads.find((l) => l.id === selectedLeadId) ?? null

  useEffect(() => {
    if (drawerOpen) {
      void refetch()
    }
  }, [drawerOpen, refetch])

  const handleLeadClick = (lead: Lead) => {
    setSelectedLeadId(lead.id)
    setDrawerOpen(true)
  }

  const handleAddLead = (stage: string) => {
    setModalStage(stage)
    setModalOpen(true)
  }

  const handleCreate = async (values: {
    contact_name: string
    company?: string
    email?: string
    phone?: string
    linkedin_url?: string
    job_title?: string
    country?: string
    industry?: string
    domain?: string
    source: string
    service_interest?: string
    budget_range?: string
    stage: string
    assigned_to?: string
    next_follow_up?: string
    description?: string
    priority: 'hot' | 'warm' | 'cold'
    tags: string[]
    lead_score: number | null
  }) => {
    try {
      await createLead.mutateAsync({
        contact_name: values.contact_name,
        company: values.company || null,
        email: values.email || null,
        phone: values.phone || null,
        linkedin_url: values.linkedin_url || null,
        job_title: values.job_title || null,
        country: values.country || null,
        industry: values.industry || null,
        domain: values.domain || null,
        source: values.source,
        service_interest: values.service_interest || null,
        budget_range: values.budget_range || null,
        stage: values.stage,
        assigned_to: values.assigned_to || null,
        next_follow_up: values.next_follow_up || null,
        description: values.description?.trim() || null,
        priority: values.priority,
        tags: values.tags,
        lead_score: values.lead_score,
      })
      toast.success('Lead created')
      setModalOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create lead')
    }
  }

  return (
    <DashboardShell title="Leads" notificationCount={0}>
      {canSeeProspects && (
        <div className="flex items-center gap-2 mb-3">
          <Link href="/leads/import" className="text-[13px] text-[var(--color-accent)] mr-2">
            Import
          </Link>
          <Link href="/leads/suppression" className="text-[13px] text-[var(--color-accent)] mr-2">
            Suppression
          </Link>
          <Link href="/leads/verification" className="text-[13px] text-[var(--color-accent)] mr-2">
            Verification
          </Link>
          <button
            type="button"
            onClick={() => {
              setPipelineView('pipeline')
              setPage(1)
            }}
            className="h-[32px] px-3 rounded-lg text-[13px] font-medium border"
            style={{
              borderColor:
                pipelineView === 'pipeline'
                  ? 'var(--color-accent)'
                  : 'var(--color-border)',
              color:
                pipelineView === 'pipeline'
                  ? 'var(--color-accent)'
                  : 'var(--color-text-muted)',
            }}
          >
            Pipeline
          </button>
          <button
            type="button"
            onClick={() => {
              setPipelineView('prospects')
              setPage(1)
            }}
            className="h-[32px] px-3 rounded-lg text-[13px] font-medium border"
            style={{
              borderColor:
                pipelineView === 'prospects'
                  ? 'var(--color-accent)'
                  : 'var(--color-border)',
              color:
                pipelineView === 'prospects'
                  ? 'var(--color-accent)'
                  : 'var(--color-text-muted)',
            }}
          >
            Prospects
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-4 mb-4">
        <LeadsToolbar
          view={view}
          onViewChange={setView}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          stageFilter={stageFilter}
          onStageFilterChange={setStageFilter}
          priorityFilter={priorityFilter}
          onPriorityFilterChange={setPriorityFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          sourceFilter={sourceFilter}
          onSourceFilterChange={setSourceFilter}
          assignedToFilter={assignedToFilter}
          onAssignedToFilterChange={setAssignedToFilter}
          assigneeOptions={assigneeOptions}
          filterActive={hasActiveFilters}
        />
        <Button
          variant="primary"
          size="md"
          icon={<Plus size={15} />}
          onClick={() => {
            setModalStage('new_lead')
            setModalOpen(true)
          }}
          className="rounded-lg shrink-0"
        >
          New Lead
        </Button>
      </div>

      {isLoading && (
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[280px] rounded-xl animate-pulse bg-[var(--color-surface-hover)] border border-[var(--color-border)]"
            />
          ))}
        </div>
      )}

      {isError && (
        <p className="text-[14px] text-[var(--color-danger)]">
          {error instanceof Error ? error.message : 'Failed to load leads'}
        </p>
      )}

      {!isLoading && !isError && pipelineView === 'prospects' && leads.length === 0 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-16 text-center">
          <p className="text-[16px] font-semibold text-[var(--color-text-heading)] mb-1">
            No prospects yet
          </p>
          <p className="text-[13px] text-[var(--color-text-muted)]">
            Imported raw and enriched leads will appear here.
          </p>
        </div>
      )}

      {!isLoading && !isError && pipelineView === 'prospects' && leads.length > 0 && (
        <ProspectsTable
          leads={leads}
          onLeadClick={handleLeadClick}
          onChanged={() => void refetch()}
          isAdmin={profile?.role === 'admin'}
        />
      )}

      {!isLoading && !isError && pipelineView === 'pipeline' && leads.length === 0 && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-16 text-center">
          <p className="text-[16px] font-semibold text-[var(--color-text-heading)] mb-1">
            {hasActiveFilters ? 'No matching leads' : 'No leads yet'}
          </p>
          <p className="text-[13px] text-[var(--color-text-muted)] mb-4">
            {hasActiveFilters
              ? 'Try a different assignee or clear the current filters.'
              : 'Create your first lead to start the pipeline.'}
          </p>
          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                setSearchQuery('')
                setStageFilter('')
                setPriorityFilter('')
                setStatusFilter('')
                setSourceFilter('')
                setAssignedToFilter('')
              }}
            >
              Clear filters
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setModalStage('new_lead')
                setModalOpen(true)
              }}
            >
              New Lead
            </Button>
          )}
        </div>
      )}

      {!isLoading && !isError && pipelineView === 'pipeline' && leads.length > 0 && view === 'kanban' && (
        <LeadsKanban
          leads={leads}
          onLeadClick={handleLeadClick}
          onAddLead={handleAddLead}
        />
      )}

      {!isLoading && !isError && pipelineView === 'pipeline' && leads.length > 0 && view === 'list' && (
        <>
        <LeadsTable
          leads={leads}
          onLeadClick={handleLeadClick}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />
        <div className="flex items-center justify-between mt-4">
          <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
            {total} leads
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="md"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              size="md"
              disabled={page * 50 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
        </>
      )}

      <LeadDrawer
        lead={selectedLead}
        open={drawerOpen}
        isDeleting={deleteLead.isPending}
        onClose={() => {
          setDrawerOpen(false)
          setSelectedLeadId(null)
        }}
        onDelete={
          selectedLead && canDeleteLead(profile, selectedLead)
            ? async (lead) => {
                try {
                  await deleteLead.mutateAsync(lead.id)
                  toast.success('Lead deleted')
                  setDrawerOpen(false)
                  setSelectedLeadId(null)
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : 'Failed to delete',
                  )
                }
              }
            : undefined
        }
      />

      <NewLeadModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultStage={modalStage}
        onSubmit={(values) => {
          void handleCreate(values)
        }}
        loading={createLead.isPending}
        canAssign={
          profile?.role === 'admin' || profile?.role === 'manager'
        }
      />
    </DashboardShell>
  )
}
