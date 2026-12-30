import { useEffect, useRef, useState } from 'react'
import { Plus, ChevronDown, ChevronUp, Check, X, Users, Vote, Trophy, Trash2, Edit2, FileText, GripVertical } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { Spinner } from '../../components/ui/Spinner'
import { logAction } from '../../lib/adminLog'

interface Designation { id: string; name_en: string; slug: string }
interface Nomination {
  id: string; title: string; description: string | null; designation_id: string | null
  nomination_fee: number; nomination_start: string | null; nomination_end: string | null
  voting_start: string | null; voting_end: string | null
  status: 'draft' | 'nomination_open' | 'voting_open' | 'closed'
  created_at: string
  designations?: { name_en: string } | null
}
interface Candidate {
  id: string; nomination_id: string; user_id: string; status: 'pending' | 'approved' | 'rejected'
  created_at: string; approved_at: string | null
  profiles?: { full_name: string; member_id: string | null; profile_photo_url: string | null } | null
}
interface VoteCount { candidate_id: string; count: number }

// Status is derived automatically from dates — no manual change needed
function getDerivedStatus(nom: Nomination): 'nomination_open' | 'voting_open' | 'closed' {
  const now = new Date()
  // .split('T')[0] strips time in case DB returns full ISO string
  const nomEnd = nom.nomination_end ? new Date(nom.nomination_end.split('T')[0] + 'T23:59:59') : null
  const voteEnd = nom.voting_end ? new Date(nom.voting_end.split('T')[0] + 'T23:59:59') : null
  if (voteEnd && now > voteEnd) return 'closed'
  if (nomEnd && now > nomEnd) return 'voting_open'
  return 'nomination_open'
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  nomination_open: { label: 'Nominations Open', color: 'bg-blue-100 text-blue-700' },
  voting_open:     { label: 'Voting Open',       color: 'bg-green-100 text-green-700' },
  closed:          { label: 'Closed',            color: 'bg-purple-100 text-purple-700' },
}

export function AdminNominations() {
  const { user } = useAuth()
  const [nominations, setNominations] = useState<Nomination[]>([])
  const [designations, setDesignations] = useState<Designation[]>([])
  const [candidates, setCandidates] = useState<Record<string, Candidate[]>>({})
  const [voteCounts, setVoteCounts] = useState<Record<string, VoteCount[]>>({})
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [approveModal, setApproveModal] = useState<{ candidate: Candidate; nom: Nomination } | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'Online' | 'Offline'>('Online')
  const [votersModal, setVotersModal] = useState<{ candidateName: string; voters: { full_name: string; member_id: string | null; profile_photo_url: string | null }[] } | null>(null)
  const [editingNom, setEditingNom] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ designation_id: '', title: '', description: '', nomination_fee: '', nomination_end: '', voting_end: '' })
  const [showTnC, setShowTnC] = useState(false)
  const [tncId, setTncId] = useState<string | null>(null)
  const [tncSections, setTncSections] = useState<{ title: string; points: string[] }[]>([])
  const [tncSaving, setTncSaving] = useState(false)
  const [form, setForm] = useState({
    designation_id: '', title: '', description: '',
    nomination_fee: '', nomination_end: '', voting_end: '',
  })
  const [formPoints, setFormPoints] = useState<string[]>([''])
  const [editPoints, setEditPoints] = useState<string[]>([''])

  function pointsToText(pts: string[]) { return pts.filter(p => p.trim()).map(p => `• ${p.trim()}`).join('\n') }
  function textToPoints(txt: string): string[] {
    const pts = txt.split('\n').map(l => l.replace(/^[•\-\*]\s*/, '').trim()).filter(Boolean)
    return pts.length ? pts : ['']
  }

  async function fetchAll() {
    const [nomRes, desigRes] = await Promise.all([
      supabase.from('nominations').select('*, designations(name_en)').order('created_at', { ascending: false }),
      supabase.from('designations').select('id, name_en, slug').order('name_en'),
    ])
    setNominations((nomRes.data as Nomination[]) || [])
    setDesignations((desigRes.data as Designation[]) || [])
    setLoading(false)
  }

  useEffect(() => { fetchAll() }, [])

  async function openTnC() {
    const { data } = await supabase.from('nomination_settings').select('*').limit(1).single()
    if (data) {
      setTncId(data.id)
      setTncSections((data.terms_and_conditions as any)?.sections || [])
    } else {
      setTncSections([])
    }
    setShowTnC(true)
  }

  async function saveTnC() {
    setTncSaving(true)
    const payload = { terms_and_conditions: { sections: tncSections }, updated_at: new Date().toISOString() }
    if (tncId) {
      await supabase.from('nomination_settings').update(payload).eq('id', tncId)
    } else {
      const { data } = await supabase.from('nomination_settings').insert(payload).select().single()
      if (data) setTncId((data as any).id)
    }
    setTncSaving(false)
    setShowTnC(false)
    toast.success('Terms & Conditions saved')
  }

  function addSection() { setTncSections(s => [...s, { title: '', points: [''] }]) }
  function removeSection(i: number) { setTncSections(s => s.filter((_, idx) => idx !== i)) }
  function updateSectionTitle(i: number, v: string) { setTncSections(s => s.map((sec, idx) => idx === i ? { ...sec, title: v } : sec)) }
  function addPoint(si: number) { setTncSections(s => s.map((sec, idx) => idx === si ? { ...sec, points: [...sec.points, ''] } : sec)) }
  function removePoint(si: number, pi: number) { setTncSections(s => s.map((sec, idx) => idx === si ? { ...sec, points: sec.points.filter((_, i) => i !== pi) } : sec)) }
  function updatePoint(si: number, pi: number, v: string) { setTncSections(s => s.map((sec, idx) => idx === si ? { ...sec, points: sec.points.map((p, i) => i === pi ? v : p) } : sec)) }

  async function fetchCandidates(nomId: string) {
    const { data } = await supabase.from('nomination_candidates')
      .select('*, profiles!nomination_candidates_user_id_fkey(full_name, member_id, profile_photo_url)')
      .eq('nomination_id', nomId).order('created_at')
    setCandidates(prev => ({ ...prev, [nomId]: (data as Candidate[]) || [] }))

    const { data: votes } = await supabase.from('nomination_votes')
      .select('candidate_id').eq('nomination_id', nomId)
    const counts: Record<string, number> = {}
    ;(votes || []).forEach((v: any) => { counts[v.candidate_id] = (counts[v.candidate_id] || 0) + 1 })
    setVoteCounts(prev => ({
      ...prev,
      [nomId]: Object.entries(counts).map(([candidate_id, count]) => ({ candidate_id, count }))
    }))
  }

  function toggleExpand(id: string) {
    if (expanded === id) { setExpanded(null); return }
    setExpanded(id)
    fetchCandidates(id)
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) return toast.error('Title required')
    setSaving(true)
    const { error } = await supabase.from('nominations').insert({
      designation_id: form.designation_id || null,
      title: form.title.trim(),
      description: pointsToText(formPoints) || null,
      nomination_fee: Number(form.nomination_fee) || 0,
      nomination_start: null,
      nomination_end: form.nomination_end || null,
      voting_start: null,
      voting_end: form.voting_end || null,
      status: 'nomination_open',
      created_by: user?.id,
    })
    setSaving(false)
    if (error) { toast.error(error.message); return }
    toast.success('Nomination created')
    setShowForm(false)
    setForm({ designation_id: '', title: '', description: '', nomination_fee: '', nomination_end: '', voting_end: '' })
    setFormPoints([''])
    fetchAll()
  }

  async function showVoters(candidateId: string, candidateName: string, nomId: string) {
    const { data } = await supabase
      .from('nomination_votes')
      .select('profiles!nomination_votes_voter_id_fkey(full_name, member_id, profile_photo_url)')
      .eq('candidate_id', candidateId)
      .eq('nomination_id', nomId)
    const voters = ((data || []) as any[]).map(v => v.profiles).filter(Boolean)
    setVotersModal({ candidateName, voters })
  }

  function startEdit(nom: Nomination) {
    setEditingNom(nom.id)
    setEditPoints(textToPoints(nom.description || ''))
    setEditForm({
      designation_id: nom.designation_id || '',
      title: nom.title,
      description: nom.description || '',
      nomination_fee: String(nom.nomination_fee),
      nomination_end: nom.nomination_end ? nom.nomination_end.split('T')[0] : '',
      voting_end: nom.voting_end ? nom.voting_end.split('T')[0] : '',
    })
  }

  async function saveEdit(id: string) {
    if (!editForm.title.trim()) return toast.error('Title required')
    setSaving(true)
    const { error } = await supabase.from('nominations').update({
      designation_id: editForm.designation_id || null,
      title: editForm.title.trim(),
      description: pointsToText(editPoints) || null,
      nomination_fee: Number(editForm.nomination_fee) || 0,
      nomination_end: editForm.nomination_end || null,
      voting_end: editForm.voting_end || null,
    }).eq('id', id)
    setSaving(false)
    if (error) { toast.error(error.message); return }
    toast.success('Nomination updated')
    logAction('update', 'nomination', editForm.title, id)
    setEditingNom(null)
    fetchAll()
  }

  async function deleteNomination(nom: Nomination) {
    if (!confirm(`Delete "${nom.title}"? This will also remove related payment records.`)) return
    // Delete related nomination fee payments first
    await supabase.from('donations').delete().like('purpose', `Nomination Fee — ${nom.title}%`)
    // Cascades to candidates + votes via FK
    const { error } = await supabase.from('nominations').delete().eq('id', nom.id)
    if (error) { toast.error(error.message); return }
    toast.success('Nomination and related payments deleted')
    logAction('delete', 'nomination', nom.title, nom.id)
    fetchAll()
  }

  async function approveCandidate(candidate: Candidate, nom: Nomination, method: 'Online' | 'Offline') {
    setApproveModal(null)
    setSaving(true)
    const { error } = await supabase.from('nomination_candidates').update({
      status: 'approved', approved_by: user?.id, approved_at: new Date().toISOString()
    }).eq('id', candidate.id)
    if (error) { toast.error(error.message); setSaving(false); return }

    if (nom.nomination_fee > 0) {
      await supabase.from('donations').insert({
        user_id: candidate.user_id,
        amount: nom.nomination_fee,
        donation_date: new Date().toISOString().split('T')[0],
        purpose: `Nomination Fee — ${nom.title}`,
        payment_method: method,
        recorded_by: user?.id,
      })
    }

    toast.success(`Candidate approved · ₹${nom.nomination_fee.toLocaleString()} recorded (${method})`)
    logAction('update', 'nomination', `Approved candidate`, candidate.id)
    fetchCandidates(nom.id)
    setSaving(false)
  }

  async function rejectCandidate(candidateId: string, nomId: string) {
    const { error } = await supabase.from('nomination_candidates').update({ status: 'rejected' }).eq('id', candidateId)
    if (error) { toast.error(error.message); return }
    toast.success('Candidate rejected')
    fetchCandidates(nomId)
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>

  return (
    <div className="space-y-5">

      {/* Voters Modal */}
      {votersModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setVotersModal(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div>
                <h3 className="font-bold text-text-primary">Voters for {votersModal.candidateName}</h3>
                <p className="text-xs text-text-secondary mt-0.5">{votersModal.voters.length} vote{votersModal.voters.length !== 1 ? 's' : ''}</p>
              </div>
              <button onClick={() => setVotersModal(null)} className="p-2 rounded-lg hover:bg-gray-100">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="p-4 max-h-72 overflow-y-auto">
              {votersModal.voters.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-6">No votes yet.</p>
              ) : (
                <div className="space-y-2">
                  {votersModal.voters.map((v, i) => (
                    <div key={i} className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-lg">
                      {v.profile_photo_url ? (
                        <img src={v.profile_photo_url} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-xs font-bold text-primary">
                          {v.full_name?.charAt(0)}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-medium text-text-primary">{v.full_name}</p>
                        {v.member_id && <p className="text-xs text-text-secondary">{v.member_id}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Approve + Payment Method Modal */}
      {approveModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-6 h-6 text-green-600" />
            </div>
            <h3 className="text-lg font-bold text-text-primary text-center mb-1">Approve Candidate</h3>
            <p className="text-sm text-text-secondary text-center mb-4">
              <span className="font-medium text-text-primary">{approveModal.candidate.profiles?.full_name}</span>
              {approveModal.nom.nomination_fee > 0 && (
                <> · ₹{approveModal.nom.nomination_fee.toLocaleString()} will be recorded</>
              )}
            </p>
            {approveModal.nom.nomination_fee > 0 && (
              <div className="mb-5">
                <p className="text-xs font-medium text-text-secondary mb-2">Payment Method</p>
                <div className="flex gap-3">
                  {(['Online', 'Offline'] as const).map(m => (
                    <button key={m} type="button" onClick={() => setPaymentMethod(m)}
                      className={`flex-1 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${
                        paymentMethod === m ? 'border-primary bg-primary/5 text-primary' : 'border-border text-text-secondary hover:border-primary/40'
                      }`}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => setApproveModal(null)}
                className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm font-medium text-text-secondary hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={() => approveCandidate(approveModal.candidate, approveModal.nom, paymentMethod)}
                disabled={saving}
                className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 disabled:opacity-60 flex items-center justify-center gap-1.5">
                {saving ? <Spinner className="w-4 h-4" /> : <Check className="w-4 h-4" />} Approve
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Nominations</h1>
          <p className="text-sm text-text-secondary mt-1">Create and manage designation nomination elections</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openTnC}
            className="flex items-center gap-2 px-4 py-2 border border-border bg-white text-text-secondary rounded-lg text-sm font-medium hover:bg-gray-50">
            <FileText className="w-4 h-4" /> Terms &amp; Conditions
          </button>
          <button onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">
            <Plus className="w-4 h-4" /> Create Nomination
          </button>
        </div>
      </div>

      {/* T&C Modal */}
      {showTnC && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl my-8 shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-lg font-bold text-text-primary">Terms &amp; Conditions</h2>
              <button onClick={() => setShowTnC(false)} className="p-2 rounded-lg hover:bg-gray-100">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {tncSections.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No sections yet. Add a section to get started.</p>
              )}
              {tncSections.map((sec, si) => (
                <div key={si} className="border border-border rounded-xl overflow-hidden">
                  {/* Section header */}
                  <div className="flex items-center gap-2 bg-gray-50 px-4 py-2.5 border-b border-border">
                    <GripVertical className="w-4 h-4 text-gray-300 shrink-0" />
                    <input value={sec.title} onChange={e => updateSectionTitle(si, e.target.value)}
                      placeholder="Section title"
                      className="flex-1 text-sm font-semibold bg-transparent focus:outline-none" />
                    <button onClick={() => removeSection(si)} className="p-1 text-gray-400 hover:text-red-500 shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {/* Points */}
                  <div className="p-3 space-y-2">
                    {sec.points.map((pt, pi) => (
                      <div key={pi} className="flex items-start gap-2">
                        <span className="text-gray-400 text-sm mt-1.5 shrink-0">•</span>
                        <input value={pt} onChange={e => updatePoint(si, pi, e.target.value)}
                          placeholder={`Point ${pi + 1}`}
                          className="flex-1 border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                        {sec.points.length > 1 && (
                          <button onClick={() => removePoint(si, pi)} className="p-1.5 text-gray-400 hover:text-red-500 shrink-0 mt-0.5">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button onClick={() => addPoint(si)}
                      className="text-xs text-primary hover:underline flex items-center gap-1 ml-5 mt-1">
                      <Plus className="w-3 h-3" /> Add point
                    </button>
                  </div>
                </div>
              ))}
              <button onClick={addSection}
                className="w-full border-2 border-dashed border-border rounded-xl py-3 text-sm text-text-secondary hover:border-primary/40 hover:text-primary transition-colors flex items-center justify-center gap-2">
                <Plus className="w-4 h-4" /> Add Section
              </button>
              <p className="text-[11px] text-gray-400 text-center">
                Suggested: 2–4 sections (e.g. General Duties, Code of Conduct, Governance, Eligibility) · 3–6 points per section
              </p>
            </div>
            <div className="flex justify-end gap-3 px-5 pb-5">
              <button onClick={() => setShowTnC(false)} className="px-4 py-2 border border-border rounded-lg text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={saveTnC} disabled={tncSaving}
                className="flex items-center gap-2 px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
                {tncSaving ? <Spinner className="w-4 h-4" /> : <Check className="w-4 h-4" />} Save T&amp;C
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Form */}
      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-xl border border-border p-5 space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">New Nomination</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Title *</label>
              <input required value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g. President Election 2027"
                className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Designation</label>
              <select value={form.designation_id} onChange={e => setForm(f => ({ ...f, designation_id: e.target.value }))}
                className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30">
                <option value="">— Any / Not specified —</option>
                {designations.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-2">Duties &amp; Responsibilities</label>
              <BulletEditor points={formPoints} onChange={setFormPoints} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nomination Fee (₹)</label>
              <input type="number" min="0" value={form.nomination_fee} onChange={e => setForm(f => ({ ...f, nomination_fee: e.target.value }))}
                placeholder="0" className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div />
            <DateField label="Nomination Last Date" value={form.nomination_end} onChange={v => setForm(f => ({ ...f, nomination_end: v }))} />
            <DateField label="Voting Last Date" value={form.voting_end} onChange={v => setForm(f => ({ ...f, voting_end: v }))} />
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={saving} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
              {saving && <Spinner className="w-4 h-4" />} Create Nomination
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border border-border rounded-lg text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
          </div>
        </form>
      )}

      {/* Nominations list */}
      {nominations.length === 0 && !showForm && (
        <div className="bg-white rounded-xl border border-border p-10 text-center text-text-secondary">No nominations yet.</div>
      )}

      {nominations.map(nom => {
        const nomCandidates = candidates[nom.id] || []
        const isExpanded = expanded === nom.id
        const getVotes = (cid: string) => voteCounts[nom.id]?.find(v => v.candidate_id === cid)?.count || 0
        const sortedCandidates = [...nomCandidates].sort((a, b) => getVotes(b.id) - getVotes(a.id))

        return (
          <div key={nom.id} className="bg-white rounded-xl border border-border overflow-hidden">
            {/* Header row */}
            <div className="flex items-center gap-4 p-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-text-primary">{nom.title}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${STATUS_LABELS[getDerivedStatus(nom)].color}`}>
                    {STATUS_LABELS[getDerivedStatus(nom)].label}
                  </span>
                  {nom.designations && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-50 text-primary font-medium">{nom.designations.name_en}</span>
                  )}
                </div>
                <div className="flex items-center gap-4 mt-1 text-xs text-text-secondary">
                  <span>Fee: ₹{nom.nomination_fee.toLocaleString()}</span>
                  {nom.nomination_end && <span>Nom. closes: {new Date(nom.nomination_end).toLocaleDateString('en-IN')}</span>}
                  {nom.voting_end && <span>Vote closes: {new Date(nom.voting_end).toLocaleDateString('en-IN')}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => startEdit(nom)}
                  className="p-2 text-text-secondary hover:text-primary hover:bg-primary/5 rounded-lg transition-colors" title="Edit">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => toggleExpand(nom.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded-lg text-text-secondary hover:bg-gray-50">
                  <Users className="w-3.5 h-3.5" />
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                <button onClick={() => deleteNomination(nom)}
                  className="p-2 text-text-secondary hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Inline Edit Form */}
            {editingNom === nom.id && (
              <div className="border-t border-border bg-blue-50/40 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="block text-xs font-medium mb-1">Title</label>
                    <input value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}
                      className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30" /></div>
                  <div><label className="block text-xs font-medium mb-1">Designation</label>
                    <select value={editForm.designation_id} onChange={e => setEditForm(f => ({ ...f, designation_id: e.target.value }))}
                      className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="">— Any / Not specified —</option>
                      {designations.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
                    </select></div>
                  <div><label className="block text-xs font-medium mb-1">Nomination Fee (₹)</label>
                    <input type="number" min="0" value={editForm.nomination_fee} onChange={e => setEditForm(f => ({ ...f, nomination_fee: e.target.value }))}
                      className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/30" /></div>
                  <div className="sm:col-span-2"><label className="block text-xs font-medium mb-2">Duties &amp; Responsibilities</label>
                    <BulletEditor points={editPoints} onChange={setEditPoints} /></div>
                  <DateField label="Nomination Last Date" value={editForm.nomination_end} onChange={v => setEditForm(f => ({ ...f, nomination_end: v }))} />
                  <DateField label="Voting Last Date" value={editForm.voting_end} onChange={v => setEditForm(f => ({ ...f, voting_end: v }))} />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => saveEdit(nom.id)} disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-60">
                    {saving ? <Spinner className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />} Save
                  </button>
                  <button onClick={() => setEditingNom(null)} className="flex items-center gap-1.5 px-4 py-1.5 border border-border rounded-lg text-xs text-text-secondary hover:bg-gray-50">
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Candidates section */}
            {isExpanded && (
              <div className="border-t border-border bg-gray-50 p-4">
                <h4 className="text-xs font-semibold text-text-secondary uppercase mb-3">
                  Candidates ({nomCandidates.length})
                </h4>
                {nomCandidates.length === 0 && (
                  <p className="text-sm text-gray-400">No applications yet.</p>
                )}
                <div className="space-y-2">
                  {sortedCandidates.map((c, rank) => {
                    const votes = getVotes(c.id)
                    return (
                      <div key={c.id} className="flex items-center gap-3 bg-white rounded-lg p-3 border border-border">
                        {nom.status === 'closed' && (
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${rank === 0 ? 'bg-amber-400 text-white' : 'bg-gray-100 text-gray-500'}`}>
                            {rank === 0 ? <Trophy className="w-3.5 h-3.5" /> : rank + 1}
                          </span>
                        )}
                        {c.profiles?.profile_photo_url ? (
                          <img src={c.profiles.profile_photo_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-sm font-bold text-primary">
                            {c.profiles?.full_name?.charAt(0)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-text-primary">{c.profiles?.full_name}</p>
                          <p className="text-xs text-text-secondary">{c.profiles?.member_id}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {/* Vote count — click to see voter names */}
                          <button
                            onClick={() => showVoters(c.id, c.profiles?.full_name || 'Candidate', nom.id)}
                            className="flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 px-2 py-1 rounded-lg hover:bg-primary/20 transition-colors"
                            title="Click to see voters"
                          >
                            <Vote className="w-3.5 h-3.5" /> {votes}
                          </button>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                            c.status === 'approved' ? 'bg-green-100 text-green-700' :
                            c.status === 'rejected' ? 'bg-red-100 text-red-600' :
                            'bg-yellow-100 text-yellow-700'}`}>
                            {c.status.charAt(0).toUpperCase() + c.status.slice(1)}
                          </span>
                          {c.status === 'pending' && (
                            <div className="flex gap-1">
                              <button onClick={() => { setApproveModal({ candidate: c, nom }); setPaymentMethod('Online') }} disabled={saving}
                                className="p-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100">
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => rejectCandidate(c.id, nom.id)}
                                className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function BulletEditor({ points, onChange }: { points: string[]; onChange: (p: string[]) => void }) {
  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {points.map((pt, i) => (
        <div key={i} className="flex items-center gap-2 px-3 py-1.5 border-b border-border last:border-b-0 bg-white">
          <span className="text-gray-400 text-sm shrink-0">•</span>
          <input value={pt} onChange={e => onChange(points.map((p, idx) => idx === i ? e.target.value : p))}
            placeholder={`Point ${i + 1}`}
            className="flex-1 text-sm focus:outline-none" />
          {points.length > 1 && (
            <button type="button" onClick={() => onChange(points.filter((_, idx) => idx !== i))}
              className="p-1 text-gray-300 hover:text-red-500 shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}
      <button type="button" onClick={() => onChange([...points, ''])}
        className="w-full text-xs text-primary hover:bg-gray-50 py-1.5 flex items-center justify-center gap-1 border-t border-dashed border-border">
        <Plus className="w-3 h-3" /> Add point
      </button>
    </div>
  )
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div>
      <label className="block text-xs font-medium mb-1">{label}</label>
      <div
        onClick={() => ref.current?.showPicker?.() ?? ref.current?.click()}
        className="w-full border border-border rounded-lg px-3 py-2 text-sm cursor-pointer hover:border-primary/60 focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary flex items-center justify-between gap-2 select-none"
      >
        <span className={value ? 'text-text-primary' : 'text-gray-400'}>
          {value
            ? new Date(value + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
            : 'Select date'}
        </span>
        <input
          ref={ref}
          type="date"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="sr-only"
        />
        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
    </div>
  )
}
