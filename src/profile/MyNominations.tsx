import { useEffect, useState } from 'react'
import { Vote, CheckCircle, Clock, X, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { Spinner } from '../components/ui/Spinner'

interface Nomination {
  id: string; title: string; description: string | null; nomination_fee: number
  nomination_end: string | null; voting_end: string | null; status: string
  designations?: { name_en: string } | null
}
interface MyApplication {
  id: string; nomination_id: string; status: 'pending' | 'approved' | 'rejected'
}

export function MyNominations() {
  const { profile } = useAuth()
  const [openNoms, setOpenNoms] = useState<Nomination[]>([])
  const [myApps, setMyApps] = useState<MyApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState<string | null>(null)
  const [confirmModal, setConfirmModal] = useState<Nomination | null>(null)
  const [checks, setChecks] = useState({ fee: false, duties: false, terms: false })
  const [tncSections, setTncSections] = useState<{ title: string; points: string[] }[]>([])
  const [showTnC, setShowTnC] = useState(false)
  const [showQR, setShowQR] = useState(false)
  const [showDuties, setShowDuties] = useState(false)

  useEffect(() => {
    if (!profile) return
    // Fetch my applications first, then get all relevant nominations
    supabase.from('nomination_candidates').select('id, nomination_id, status')
      .eq('user_id', profile.id)
      .then(async ({ data: appData }) => {
        const myApplications = (appData as MyApplication[]) || []
        setMyApps(myApplications)
        // Fetch all nominations — status derived from dates client-side
        const { data: nomData } = await supabase.from('nominations')
          .select('*, designations(name_en)')
          .order('created_at', { ascending: false })

        setOpenNoms((nomData as Nomination[]) || [])
        setLoading(false)
      })
  }, [profile?.id])

  async function applyForNomination(nom: Nomination) {
    if (!profile) return
    setApplying(nom.id)
    const { error } = await supabase.from('nomination_candidates').insert({
      nomination_id: nom.id, user_id: profile.id, status: 'pending'
    })
    setApplying(null)
    if (error) { toast.error(error.message); return }
    toast.success('Application submitted! Waiting for admin approval.')
    setMyApps(prev => [...prev, { id: Date.now().toString(), nomination_id: nom.id, status: 'pending' }])
  }

  async function reapply(app: MyApplication, nom: Nomination) {
    if (!profile) return
    setApplying(nom.id)
    // Delete the rejected application and create a fresh one
    await supabase.from('nomination_candidates').delete().eq('id', app.id)
    const { error } = await supabase.from('nomination_candidates').insert({
      nomination_id: nom.id, user_id: profile.id, status: 'pending'
    })
    setApplying(null)
    if (error) { toast.error(error.message); return }
    toast.success('Re-application submitted! Waiting for admin approval.')
    setMyApps(prev => prev.map(a => a.id === app.id ? { ...a, status: 'pending' } : a))
  }

  if (loading) return <div className="flex justify-center py-10"><Spinner /></div>

  if (!profile?.is_executive_member) return (
    <div className="bg-white rounded-xl border border-border p-10 text-center">
      <Vote className="w-10 h-10 text-gray-300 mx-auto mb-3" />
      <p className="text-text-secondary">Nominations are only available to Executive Members.</p>
    </div>
  )

  const getApp = (nomId: string) => myApps.find(a => a.nomination_id === nomId)

  return (
    <div className="space-y-4">

      {/* Nomination Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
            <div className="p-6 border-b border-border">
              <h3 className="font-bold text-text-primary text-lg">{confirmModal.title}</h3>
              <p className="text-xs text-primary mt-0.5">{confirmModal.designations?.name_en}</p>
              {confirmModal.nomination_fee > 0 && (
                <p className="text-sm text-text-secondary mt-2">Nomination fee: <span className="font-semibold text-primary">₹{confirmModal.nomination_fee.toLocaleString()}</span></p>
              )}
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs text-text-secondary font-medium uppercase tracking-wide">Please confirm the following before applying:</p>

              {/* 1. Fee checkbox + QR */}
              <div>
                {confirmModal.nomination_fee > 0 && (
                  <div className="mb-1.5">
                    <button onClick={() => setShowQR(v => !v)} className="text-xs text-primary hover:underline flex items-center gap-1">
                      {showQR ? '▲ Hide' : '▼ Scan & Pay'} via UPI
                    </button>
                    {showQR && (
                      <div className="mt-2 bg-gray-50 rounded-xl border border-border p-4 flex flex-col items-center gap-2">
                        <img src="/UPI.png" alt="UPI QR" className="w-48 h-48 object-contain rounded-lg" />
                        <p className="text-xs text-primary font-medium">akhil98310129@barodampay</p>
                        <p className="text-[10px] text-gray-400 text-center">Scan with any UPI app · Pay ₹{confirmModal.nomination_fee.toLocaleString()}</p>
                      </div>
                    )}
                  </div>
                )}
                <label className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${checks.fee ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                  <input type="checkbox" checked={checks.fee} onChange={e => setChecks(c => ({ ...c, fee: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-primary shrink-0" />
                  <span className="text-sm text-text-primary leading-snug">{confirmModal.nomination_fee > 0 ? `I am ready to pay the nomination fee of ₹${confirmModal.nomination_fee.toLocaleString()} upon approval of my application` : 'I understand the nomination process and its requirements'}</span>
                </label>
              </div>

              {/* 2. Duties checkbox */}
              <div>
                {confirmModal.description && (
                  <div className="mb-1.5">
                    <button onClick={() => setShowDuties(v => !v)} className="text-xs text-primary hover:underline flex items-center gap-1">
                      {showDuties ? '▲ Hide' : '▼ Read'} Duties &amp; Responsibilities
                    </button>
                    {showDuties && (
                      <div className="mt-2 bg-gray-50 rounded-xl border border-border p-4 max-h-40 overflow-y-auto">
                        <p className="text-xs text-text-secondary whitespace-pre-wrap">{confirmModal.description}</p>
                      </div>
                    )}
                  </div>
                )}
                <label className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${checks.duties ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                  <input type="checkbox" checked={checks.duties} onChange={e => setChecks(c => ({ ...c, duties: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-primary shrink-0" />
                  <span className="text-sm text-text-primary leading-snug">I have read and understood the duties &amp; responsibilities associated with this role</span>
                </label>
              </div>

              {/* 3. T&C checkbox + expandable */}
              <div>
                {tncSections.length > 0 && (
                  <div className="mb-1.5">
                    <button onClick={() => setShowTnC(v => !v)} className="text-xs text-primary hover:underline flex items-center gap-1">
                      {showTnC ? '▲ Hide' : '▼ Read'} Terms &amp; Conditions
                    </button>
                    {showTnC && (
                      <div className="mt-2 bg-gray-50 rounded-xl border border-border p-4 max-h-48 overflow-y-auto space-y-3">
                        {tncSections.map((sec, si) => (
                          <div key={si}>
                            <p className="text-xs font-semibold text-text-primary mb-1">{sec.title}</p>
                            <ul className="space-y-0.5">
                              {sec.points.map((pt, pi) => (
                                <li key={pi} className="text-xs text-text-secondary flex gap-1.5"><span className="text-gray-400 shrink-0">•</span>{pt}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <label className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${checks.terms ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                  <input type="checkbox" checked={checks.terms} onChange={e => setChecks(c => ({ ...c, terms: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-primary shrink-0" />
                  <span className="text-sm text-text-primary leading-snug">I agree to the terms and conditions of this nomination and the organization's governance rules</span>
                </label>
              </div>
            </div>
            <div className="flex gap-3 px-6 pb-6">
              <button onClick={() => setConfirmModal(null)}
                className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm font-medium text-text-secondary hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={() => { applyForNomination(confirmModal); setConfirmModal(null) }}
                disabled={!checks.fee || !checks.duties || !checks.terms || applying === confirmModal.id}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                {applying === confirmModal.id ? <Spinner className="w-4 h-4" /> : <Vote className="w-4 h-4" />}
                Submit Application
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Vote className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-text-primary">Nomination Applications</h2>
        </div>
        <Link to="/nominations" className="flex items-center gap-1.5 text-xs text-primary font-medium hover:underline">
          <ExternalLink className="w-3.5 h-3.5" /> View Voting Page
        </Link>
      </div>

      {openNoms.length === 0 && (
        <div className="bg-white rounded-xl border border-border p-10 text-center">
          <Vote className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-text-secondary">No nominations are currently open for applications.</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 items-stretch">
        {openNoms.map(nom => {
          const app = getApp(nom.id)
          // Closed if nomination_end date has passed (strip time part from ISO string)
          const isClosed = nom.nomination_end
            ? new Date(nom.nomination_end.split('T')[0] + 'T23:59:59') < new Date()
            : false
          return (
            <div key={nom.id} className="bg-white rounded-xl border border-border overflow-hidden flex flex-col">
              <div className="p-4 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-text-primary">{nom.title}</p>
                    {nom.designations && <p className="text-xs text-primary mt-0.5">{nom.designations.name_en}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold text-primary">₹{nom.nomination_fee.toLocaleString()}</p>
                    <p className="text-[10px] text-gray-400">nomination fee</p>
                  </div>
                </div>
                <div className="mt-2 space-y-0.5">
                  {nom.nomination_end && (
                    <p className="text-xs text-gray-400">
                      Applications close: {new Date(nom.nomination_end).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </p>
                  )}
                  {nom.nomination_end && nom.voting_end && (
                    <p className="text-xs text-gray-400">
                      Voting: {(() => {
                        const d = new Date(nom.nomination_end.split('T')[0])
                        d.setDate(d.getDate() + 1)
                        return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
                      })()} – {new Date(nom.voting_end).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </p>
                  )}
                </div>
              </div>
              <div className="border-t border-border px-4 bg-gray-50 flex items-center justify-between flex-wrap gap-2 min-h-[52px]">
                {/* Left: application action/status */}
                {!app ? (
                  isClosed ? (
                    <span className="text-xs text-gray-400 font-medium flex items-center gap-1">
                      <X className="w-3.5 h-3.5" /> Applications Closed
                    </span>
                  ) : (
                    <button onClick={async () => {
                      setConfirmModal(nom); setChecks({ fee: false, duties: false, terms: false }); setShowTnC(false); setShowQR(false); setShowDuties(false)
                      const { data } = await supabase.from('nomination_settings').select('terms_and_conditions').limit(1).single()
                      setTncSections((data as any)?.terms_and_conditions?.sections || [])
                    }}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">
                      <Vote className="w-4 h-4" /> Apply to Nominate
                    </button>
                  )
                ) : (
                  <>
                    <span className={`flex items-center gap-2 text-sm font-medium ${
                      app.status === 'approved' ? 'text-green-600' :
                      app.status === 'rejected' ? 'text-red-500' : 'text-amber-600'}`}>
                      {app.status === 'approved' && <CheckCircle className="w-4 h-4" />}
                      {app.status === 'rejected' && <X className="w-4 h-4" />}
                      {app.status === 'pending' && <Clock className="w-4 h-4" />}
                      {app.status === 'approved' ? 'Application Approved' :
                       app.status === 'rejected' ? 'Application Rejected' : 'Pending Approval'}
                    </span>
                    {app.status === 'rejected' && !isClosed && (
                      <button onClick={() => reapply(app, nom)} disabled={applying === nom.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-primary/30 text-primary rounded-lg hover:bg-primary/5 disabled:opacity-60">
                        {applying === nom.id ? <Spinner className="w-3.5 h-3.5" /> : <Vote className="w-3.5 h-3.5" />}
                        Re-apply
                      </button>
                    )}
                  </>
                )}
                {/* Right: election phase badge */}
                <div className="flex items-center gap-2">
                  {nom.nomination_fee > 0 && app?.status === 'approved' && (
                    <span className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" /> ₹{nom.nomination_fee.toLocaleString()} paid
                    </span>
                  )}
                  {nom.status === 'voting_open' && (
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" /> Voting Open
                    </span>
                  )}
                  {nom.status === 'closed' && (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-medium">Election Closed</span>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
