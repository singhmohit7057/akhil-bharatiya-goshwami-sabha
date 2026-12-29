import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { Check, X, CheckCheck } from 'lucide-react'
import { supabase, supabaseAdmin } from '../../lib/supabase'
import { logAction } from '../../lib/adminLog'
import { useAuth } from '../../hooks/useAuth'
import { formatDate } from '../../lib/utils'

import type { Profile } from '../../types'
import { Spinner } from '../../components/ui/Spinner'

export function PendingApprovals() {
  const { t, i18n } = useTranslation('admin')
  const lang = i18n.language
  const { user, isSuperAdmin } = useAuth()
  const superAdmin = isSuperAdmin()
  const [members, setMembers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [approvingSelected, setApprovingSelected] = useState(false)
  const [rejectingSelected, setRejectingSelected] = useState(false)

  useEffect(() => {
    fetchPending()
  }, [])

  async function fetchPending() {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('account_status', 'pending_approval')
      .order('created_at', { ascending: false })
    setMembers((data as Profile[]) || [])
    setLoading(false)
  }

  async function generateMemberId(): Promise<string> {
    // Find the highest existing member_id number to avoid duplicates
    const { data } = await supabase
      .from('profiles')
      .select('member_id')
      .not('member_id', 'is', null)
      .order('member_id', { ascending: false })
      .limit(1)
    const last = data?.[0]?.member_id
    const lastNum = last ? parseInt(last.replace('ABGSPB/', ''), 10) : 0
    const nextNum = (isNaN(lastNum) ? 0 : lastNum) + 1
    return `ABGSPB/${String(nextNum).padStart(4, '0')}`
  }

  async function handleApprove(id: string) {
    const memberId = await generateMemberId()

    const { error } = await supabaseAdmin.from('profiles').update({
      account_status: 'active',
      member_id: memberId,
      approved_by: user?.id,
      approved_at: new Date().toISOString(),
    }).eq('id', id)
    if (error) { toast.error('Failed: ' + error.message); return }
    const approved = members.find(m => m.id === id)
    logAction('approve', 'member', approved?.full_name || id, id, `ID: ${memberId}`)
    toast.success(`${t('members.approved')} — ID: ${memberId}`)
    fetchPending()
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === members.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(members.map((m) => m.id)))
    }
  }

  async function handleApproveSelected() {
    if (selected.size === 0) return
    if (!confirm(`Approve ${selected.size} selected member(s)?`)) return
    setApprovingSelected(true)
    let approved = 0
    for (const id of selected) {
      const memberId = await generateMemberId()
      const { error } = await supabaseAdmin.from('profiles').update({
        account_status: 'active',
        member_id: memberId,
        approved_by: user?.id,
        approved_at: new Date().toISOString(),
      }).eq('id', id)
      if (!error) approved++
    }
    toast.success(`${approved} member(s) approved`)
    setSelected(new Set())
    setApprovingSelected(false)
    fetchPending()
  }

  async function handleRejectSelected() {
    if (selected.size === 0) return
    if (!confirm(`Reject and delete ${selected.size} selected member(s)? This cannot be undone.`)) return
    setRejectingSelected(true)
    let rejected = 0
    for (const id of selected) {
      const { error } = await supabase.rpc('delete_user_completely', { user_id: id })
      if (!error) rejected++
    }
    toast.success(`${rejected} member(s) rejected & deleted`)
    setSelected(new Set())
    setRejectingSelected(false)
    fetchPending()
  }

  async function handleReject(id: string) {
    if (!confirm(t('members.rejectConfirm'))) return
    const { error } = await supabase.rpc('delete_user_completely', { user_id: id })
    if (error) { toast.error('Failed to reject'); return }
    const rejected = members.find(m => m.id === id)
    logAction('reject', 'member', rejected?.full_name || id, id)
    toast.success('Registration rejected & deleted')
    fetchPending()
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-sm text-text-secondary mb-0.5">Total Pending</p>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
            {t('members.pending')}
            <span className="text-sm font-semibold bg-amber-100 text-amber-700 px-2.5 py-0.5 rounded-full">{members.length}</span>
          </h1>
        </div>
        {superAdmin && selected.size > 0 && (
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={handleApproveSelected}
              disabled={approvingSelected || rejectingSelected}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              {approvingSelected ? 'Approving...' : `Approve Selected (${selected.size})`}
            </button>
            <button
              onClick={handleRejectSelected}
              disabled={approvingSelected || rejectingSelected}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              <X className="w-4 h-4" />
              {rejectingSelected ? 'Rejecting...' : `Reject Selected (${selected.size})`}
            </button>
          </div>
        )}
      </div>

      {members.length === 0 ? (
        <div className="bg-white rounded-xl border border-border p-8 text-center text-text-secondary">
          No pending approvals
        </div>
      ) : (
        <>
        {/* Select All bar */}
        {superAdmin && (
          <div className="flex items-center gap-3 px-4 py-2.5 bg-surface rounded-lg border border-border mb-2">
            <input
              type="checkbox"
              checked={selected.size === members.length && members.length > 0}
              onChange={toggleSelectAll}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span className="text-xs font-medium text-text-secondary">
              {selected.size === 0 ? 'Select all' : `${selected.size} of ${members.length} selected`}
            </span>
          </div>
        )}

        <div className="space-y-3">
          {members.map((m) => (
            <div
              key={m.id}
              onClick={() => superAdmin && toggleSelect(m.id)}
              className={`bg-white rounded-xl border p-4 cursor-pointer transition-colors ${
                selected.has(m.id) ? 'border-green-400 bg-green-50/40' : 'border-border hover:border-gray-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 flex-1">
                  {superAdmin && (
                    <input
                      type="checkbox"
                      checked={selected.has(m.id)}
                      onChange={() => toggleSelect(m.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-4 h-4 accent-primary cursor-pointer mt-1 shrink-0"
                    />
                  )}
                  <div className="flex-1">
                    <p className="font-medium text-text-primary">{m.full_name}</p>
                    <p className="text-sm text-text-secondary">{m.email}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-text-secondary">
                      {m.phone && <span>Phone: <strong className="text-text-primary">{m.phone}</strong></span>}
                      {m.gender && <span>Gender: <strong className="text-text-primary capitalize">{m.gender}</strong></span>}
                      {m.date_of_birth && <span>DOB: <strong className="text-text-primary">{formatDate(m.date_of_birth, lang)}</strong></span>}
                      {m.gotra && <span>Gotra: <strong className="text-text-primary">{m.gotra}</strong></span>}
                      {(m as any).caste && <span>Caste: <strong className="text-text-primary">{(m as any).caste}</strong></span>}
                      {m.city && <span>City: <strong className="text-text-primary">{m.city}</strong></span>}
                    </div>
                    <p className="text-[11px] text-text-secondary mt-2">
                      Registered {formatDate(m.created_at, lang)}
                    </p>
                  </div>
                </div>
                {superAdmin && (
                  <div className="flex gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => handleApprove(m.id)} className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700">
                      <Check className="w-4 h-4" /> {t('common:buttons.approve')}
                    </button>
                    <button onClick={() => handleReject(m.id)} className="flex items-center gap-1 px-4 py-2 bg-red-50 text-red-600 rounded-lg text-sm font-medium hover:bg-red-100">
                      <X className="w-4 h-4" /> {t('common:buttons.reject')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  )
}
