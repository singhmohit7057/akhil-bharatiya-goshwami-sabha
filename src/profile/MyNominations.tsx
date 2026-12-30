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

      <div className="grid gap-4 sm:grid-cols-2">
        {openNoms.map(nom => {
          const app = getApp(nom.id)
          // Closed if nomination_end date has passed (strip time part from ISO string)
          const isClosed = nom.nomination_end
            ? new Date(nom.nomination_end.split('T')[0] + 'T23:59:59') < new Date()
            : false
          return (
            <div key={nom.id} className="bg-white rounded-xl border border-border overflow-hidden">
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-text-primary">{nom.title}</p>
                    {nom.designations && <p className="text-xs text-primary mt-0.5">{nom.designations.name_en}</p>}
                    {nom.description && <p className="text-xs text-text-secondary mt-1">{nom.description}</p>}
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
              <div className="border-t border-border px-4 py-3 bg-gray-50 flex items-center justify-between flex-wrap gap-2">
                {/* Left: application action/status */}
                {!app ? (
                  isClosed ? (
                    <span className="text-xs text-gray-400 font-medium flex items-center gap-1">
                      <X className="w-3.5 h-3.5" /> Applications Closed
                    </span>
                  ) : (
                    <button onClick={() => applyForNomination(nom)} disabled={applying === nom.id}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
                      {applying === nom.id ? <Spinner className="w-4 h-4" /> : <Vote className="w-4 h-4" />}
                      Apply to Nominate
                    </button>
                  )
                ) : (
                  <span className={`flex items-center gap-2 text-sm font-medium ${
                    app.status === 'approved' ? 'text-green-600' :
                    app.status === 'rejected' ? 'text-red-500' : 'text-amber-600'}`}>
                    {app.status === 'approved' && <CheckCircle className="w-4 h-4" />}
                    {app.status === 'rejected' && <X className="w-4 h-4" />}
                    {app.status === 'pending' && <Clock className="w-4 h-4" />}
                    {app.status === 'approved' ? 'Application Approved' :
                     app.status === 'rejected' ? 'Application Rejected' : 'Pending Approval'}
                  </span>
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
