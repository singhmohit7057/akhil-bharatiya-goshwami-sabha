import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Vote, Trophy, Lock, CheckCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { Spinner } from '../components/ui/Spinner'
import { SEO } from '../components/SEO'

interface Nomination {
  id: string; title: string; description: string | null; designation_id: string | null
  nomination_fee: number; voting_end: string | null; status: string
  designations?: { name_en: string } | null
}
interface Candidate {
  id: string; user_id: string; status: string
  profiles?: { full_name: string; member_id: string | null; profile_photo_url: string | null } | null
}

export function NominationsPage() {
  const { profile, loading: authLoading } = useAuth()
  const [nominations, setNominations] = useState<Nomination[]>([])
  const [candidates, setCandidates] = useState<Record<string, Candidate[]>>({})
  const [myVotes, setMyVotes] = useState<Record<string, string>>({}) // nomId → candidateId
  const [voteCounts, setVoteCounts] = useState<Record<string, Record<string, number>>>({})
  const [loading, setLoading] = useState(true)
  const [voting, setVoting] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading) return
    fetchData()
  }, [authLoading, profile?.id])

  async function fetchData() {
    // Fetch all nominations; derive status from dates client-side
    const { data: noms } = await supabase
      .from('nominations')
      .select('*, designations(name_en)')
      .order('created_at', { ascending: false })
    setNominations((noms as Nomination[]) || [])

    if (!noms || noms.length === 0) { setLoading(false); return }

    // Fetch candidates and votes for all relevant nominations
    const nomIds = (noms as Nomination[]).map(n => n.id)
    const [candRes, voteRes] = await Promise.all([
      supabase.from('nomination_candidates')
        .select('*, profiles!nomination_candidates_user_id_fkey(full_name, member_id, profile_photo_url)')
        .in('nomination_id', nomIds).eq('status', 'approved'),
      supabase.from('nomination_votes').select('nomination_id, candidate_id, voter_id').in('nomination_id', nomIds),
    ])

    const candMap: Record<string, Candidate[]> = {}
    ;(candRes.data || []).forEach((c: any) => {
      if (!candMap[c.nomination_id]) candMap[c.nomination_id] = []
      candMap[c.nomination_id].push(c)
    })
    setCandidates(candMap)

    // My votes
    const myVoteMap: Record<string, string> = {}
    const countMap: Record<string, Record<string, number>> = {}
    ;(voteRes.data || []).forEach((v: any) => {
      if (v.voter_id === profile?.id) myVoteMap[v.nomination_id] = v.candidate_id
      if (!countMap[v.nomination_id]) countMap[v.nomination_id] = {}
      countMap[v.nomination_id][v.candidate_id] = (countMap[v.nomination_id][v.candidate_id] || 0) + 1
    })
    setMyVotes(myVoteMap)
    setVoteCounts(countMap)
    setLoading(false)
  }

  async function castVote(nomId: string, candidateId: string) {
    if (!profile?.id) return
    if (voting) return
    setVoting(candidateId)
    const { error } = await supabase.from('nomination_votes').insert({
      nomination_id: nomId, voter_id: profile.id, candidate_id: candidateId
    })
    setVoting(null)
    if (error) { toast.error('Failed to vote: ' + error.message); return }
    toast.success('Vote cast!')
    setMyVotes(prev => ({ ...prev, [nomId]: candidateId }))
    setVoteCounts(prev => ({
      ...prev,
      [nomId]: { ...(prev[nomId] || {}), [candidateId]: ((prev[nomId]?.[candidateId]) || 0) + 1 }
    }))
  }

  if (authLoading || loading) return <div className="flex justify-center py-20"><Spinner /></div>

  // Not logged in
  if (!profile) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Lock className="w-12 h-12 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-text-primary mb-2">Login Required</h2>
        <p className="text-text-secondary mb-4">You must be logged in to view nominations.</p>
        <Link to="/login" className="px-6 py-2.5 bg-primary text-white rounded-lg text-sm font-medium">Login</Link>
      </div>
    </div>
  )

  // Not executive
  if (!profile.is_executive_member) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Lock className="w-12 h-12 text-gray-300 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-text-primary mb-2">Executive Members Only</h2>
        <p className="text-text-secondary">Nominations and voting is restricted to Executive Members.</p>
      </div>
    </div>
  )

  const now = new Date()
  const isVotingExpired = (nom: Nomination) => {
    if (!nom.voting_end) return false
    const d = nom.voting_end.split('T')[0] // strip time if ISO string
    return new Date(d + 'T23:59:59') < now
  }

  // Treat as closed if status=closed OR voting_end date has passed
  const voting_open = nominations.filter(n => n.status === 'voting_open' && !isVotingExpired(n))
  const closed = [
    ...nominations.filter(n => n.status === 'closed'),
    ...nominations.filter(n => n.status === 'voting_open' && isVotingExpired(n)),
  ]

  return (
    <>
      <SEO title="Nominations | ABGSPB" description="Vote in designation nominations." canonical="/nominations" />
      <section className="bg-surface py-10 px-4 border-b border-gray-100 text-center">
        <h1 className="text-3xl font-bold text-text-primary mb-2">Nominations & Voting</h1>
        <p className="text-text-secondary">Cast your vote in active elections · Results shown after voting closes</p>
      </section>

      <div className="max-w-4xl mx-auto px-4 py-10 space-y-10">

        {/* Voting Open */}
        {voting_open.length > 0 && (
          <div>
            <h2 className="text-lg font-bold text-text-primary mb-4 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
              Voting Open
            </h2>
            <div className="space-y-4">
              {voting_open.map(nom => {
                const nomCandidates = candidates[nom.id] || []
                const myVote = myVotes[nom.id]
                const hasVoted = !!myVote
                return (
                  <div key={nom.id} className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-border">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-bold text-text-primary text-lg">{nom.title}</h3>
                          {nom.designations && <p className="text-sm text-primary mt-0.5">{nom.designations.name_en}</p>}
                          {nom.description && <p className="text-sm text-text-secondary mt-1">{nom.description}</p>}
                        </div>
                        {nom.voting_end && (
                          <span className="text-xs text-gray-400 shrink-0 ml-4">
                            Closes: {new Date(nom.voting_end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                      {hasVoted && (
                        <div className="mt-3 flex items-center gap-2 text-sm text-green-600 bg-green-50 rounded-lg px-3 py-2">
                          <CheckCircle className="w-4 h-4" /> You have voted in this election
                        </div>
                      )}
                    </div>
                    <div className="p-5 grid gap-3 sm:grid-cols-2">
                      {nomCandidates.map(c => {
                        const isMyVote = myVote === c.id
                        const isMe = c.user_id === profile.id
                        return (
                          <div key={c.id} className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${isMyVote ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
                            {c.profiles?.profile_photo_url ? (
                              <img src={c.profiles.profile_photo_url} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0 font-bold text-primary">
                                {c.profiles?.full_name?.charAt(0)}
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-text-primary text-sm truncate">{c.profiles?.full_name}</p>
                              <p className="text-xs text-text-secondary">{c.profiles?.member_id}</p>
                              {isMe && <p className="text-[10px] text-primary font-medium">You</p>}
                            </div>
                            {isMyVote ? (
                              <span className="flex items-center gap-1 text-xs text-primary font-semibold shrink-0">
                                <CheckCircle className="w-4 h-4" /> Voted
                              </span>
                            ) : (
                              <button onClick={() => !hasVoted && castVote(nom.id, c.id)}
                                disabled={hasVoted || voting === c.id}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-white hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed shrink-0">
                                <Vote className="w-3.5 h-3.5" />
                                {voting === c.id ? '...' : 'Vote'}
                              </button>
                            )}
                          </div>
                        )
                      })}
                      {nomCandidates.length === 0 && <p className="text-sm text-gray-400 sm:col-span-2">No approved candidates yet.</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Closed / Results */}
        {closed.length > 0 && (
          <div>
            <h2 className="text-lg font-bold text-text-primary mb-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" /> Results
            </h2>
            <div className="space-y-4">
              {closed.map(nom => {
                const nomCandidates = candidates[nom.id] || []
                const counts = voteCounts[nom.id] || {}
                const sorted = [...nomCandidates].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))
                const totalVotes = Object.values(counts).reduce((s, v) => s + v, 0)
                return (
                  <div key={nom.id} className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
                    <div className="p-5 border-b border-border bg-gray-50">
                      <h3 className="font-bold text-text-primary">{nom.title}</h3>
                      {nom.designations && <p className="text-sm text-primary">{nom.designations.name_en}</p>}
                      <p className="text-xs text-text-secondary mt-1">Total votes: {totalVotes}</p>
                    </div>
                    <div className="p-5 space-y-3">
                      {sorted.map((c, rank) => {
                        const votes = counts[c.id] || 0
                        const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0
                        return (
                          <div key={c.id} className="flex items-center gap-3">
                            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${rank === 0 ? 'bg-amber-400 text-white' : rank === 1 ? 'bg-gray-300 text-gray-700' : 'bg-orange-200 text-orange-700'}`}>
                              {rank === 0 ? '🥇' : rank === 1 ? '🥈' : '🥉'}
                            </span>
                            {c.profiles?.profile_photo_url ? (
                              <img src={c.profiles.profile_photo_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-sm font-bold text-primary">{c.profiles?.full_name?.charAt(0)}</div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-sm font-medium text-text-primary">{c.profiles?.full_name}</span>
                                <span className="text-sm font-bold text-primary">{votes} votes ({pct}%)</span>
                              </div>
                              <div className="w-full bg-gray-100 rounded-full h-2">
                                <div className="bg-primary rounded-full h-2 transition-all" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          </div>
                        )
                      })}
                      {sorted.length === 0 && <p className="text-sm text-gray-400">No candidates.</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {nominations.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <Vote className="w-12 h-12 mx-auto mb-4 opacity-30" />
            <p>No active elections at the moment.</p>
          </div>
        )}
      </div>
    </>
  )
}
