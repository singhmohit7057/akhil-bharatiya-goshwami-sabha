import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import {
  UserCheck, Users, Calendar, IndianRupee, Crown, Briefcase, Heart,
  Plus, UserPlus, CalendarPlus, CreditCard, Store, Receipt,
  Check, X, MapPin, Clock, User, Cake,
  MessageSquare, Mail, MailX, Lightbulb,
} from 'lucide-react'
import { supabase, supabaseAdmin } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { formatDate } from '../lib/utils'
import type { Profile, Event, Donation } from '../types'

interface DonationWithProfile extends Donation {
  profiles: Pick<Profile, 'full_name'>
}

export function AdminDashboard() {
  const { t } = useTranslation('admin')
  const { user } = useAuth()
  const [stats, setStats] = useState({ pending: 0, total: 0, executive: 0, governing: 0, regularMembers: 0, events: 0, donations: 0, outsiderDonations: 0, membershipAmount: 0, businesses: 0, matrimonial: 0, newThisMonth: 0 })
  const [formStats, setFormStats] = useState({ contacts: 0, donations: 0, suggestions: 0, subscribers: 0, unsubscribed: 0 })
  const [pendingMembers, setPendingMembers] = useState<Profile[]>([])
  const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([])
  const [recentPayments, setRecentPayments] = useState<DonationWithProfile[]>([])
  const [birthdayMembers, setBirthdayMembers] = useState<{ id: string; full_name: string; date_of_birth: string; profile_photo_url: string | null; daysTo: number; isToday: boolean }[]>([])
  const [memberChartData, setMemberChartData] = useState<{ year: string; total: number; executive: number; regular: number }[]>([])
  const [amountChartData, setAmountChartData] = useState<{ year: string; membership: number; memberDonation: number; outsider: number }[]>([])

  useEffect(() => {
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'pending_approval'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'active'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_executive_member', true),
      supabase.from('events').select('id', { count: 'exact', head: true }),
      supabase.from('donations').select('amount, donor_name, purpose'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'active').eq('is_executive_member', false),
      supabase.from('business_directory').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('matrimonial_profiles').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('profiles').select('*').eq('account_status', 'pending_approval').order('created_at', { ascending: false }).limit(5),
      supabase.from('events').select('*').gte('event_date', new Date().toISOString()).order('event_date', { ascending: true }).limit(3),
      supabase.from('donations').select('*, donor_name, profiles!donations_user_id_fkey(full_name)').order('donation_date', { ascending: false }).limit(5),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'active').gte('created_at', monthStart.toISOString()),
      supabase.from('designations').select('slug').eq('is_admin_role', true),
    ]).then(async ([pendingRes, totalRes, execRes, eventsRes, donationsRes, regularRes, bizRes, matRes, pendingList, eventList, paymentList, newMonthRes, desigRes]) => {
      const allDonations = (donationsRes.data || []) as any[]
      const totalDonations = allDonations.filter((d: any) => !d.donor_name && d.purpose !== 'Executive Membership' && !String(d.purpose || '').startsWith('Nomination Fee')).reduce((sum: number, d: any) => sum + Number(d.amount), 0)
      const outsiderDonations = allDonations.filter((d: any) => d.donor_name).reduce((sum: number, d: any) => sum + Number(d.amount), 0)
      const membershipAmount = allDonations.filter((d: any) => d.purpose === 'Executive Membership').reduce((sum: number, d: any) => sum + Number(d.amount), 0)
      const governingSlugs = (desigRes.data || []).map((d: any) => d.slug).filter(Boolean)
      let governingCount = 0
      if (governingSlugs.length > 0) {
        const { count } = await supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('account_status', 'active').in('role', governingSlugs)
        governingCount = count || 0
      }
      setStats({
        pending: pendingRes.count || 0,
        total: totalRes.count || 0,
        executive: execRes.count || 0,
        governing: governingCount,
        regularMembers: regularRes.count || 0,
        events: eventsRes.count || 0,
        donations: totalDonations,
        outsiderDonations,
        membershipAmount,
        businesses: bizRes.count || 0,
        matrimonial: matRes.count || 0,
        newThisMonth: newMonthRes.count || 0,
      })
      setPendingMembers((pendingList.data as Profile[]) || [])
      setUpcomingEvents((eventList.data as Event[]) || [])
      setRecentPayments((paymentList.data as DonationWithProfile[]) || [])
    })

    Promise.all([
      supabase.from('contact_submissions').select('id', { count: 'exact', head: true }),
      supabase.from('donation_submissions').select('id', { count: 'exact', head: true }),
      supabase.from('suggestion_submissions').select('id', { count: 'exact', head: true }),
      supabase.from('email_subscribers').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('email_subscribers').select('id', { count: 'exact', head: true }).eq('is_active', false),
    ]).then(([cRes, dRes, sRes, subRes, unsubRes]) => {
      setFormStats({
        contacts: cRes.count || 0,
        donations: dRes.count || 0,
        suggestions: sRes.count || 0,
        subscribers: subRes.count || 0,
        unsubscribed: unsubRes.count || 0,
      })
    })

    // Chart data — Nov-Oct year comparison
    ;(async () => {
      const now = new Date()

      // Returns "YYYY-YY" label e.g. "2024-25"
      const getNovOctYear = (dateStr: string): string => {
        const d = new Date(dateStr)
        const yr = d.getFullYear()
        return d.getMonth() >= 10
          ? `${yr}-${String(yr + 1).slice(2)}`
          : `${yr - 1}-${String(yr).slice(2)}`
      }

      const [membersRes, paymentsRes] = await Promise.all([
        supabase.from('profiles').select('created_at, is_executive_member').eq('account_status', 'active'),
        supabase.from('donations').select('donation_date, amount, purpose, donor_name'),
      ])

      const memberRows = (membersRes.data || []) as { created_at: string; is_executive_member: boolean }[]
      const paymentRows = (paymentsRes.data || []) as { donation_date: string; amount: number; purpose: string | null; donor_name: string | null }[]

      // Build cumulative member count per Nov-Oct year
      // Sort all members by created_at
      const sorted = [...memberRows].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      // Find all distinct years
      const yearSet = new Set<string>()
      sorted.forEach(r => yearSet.add(getNovOctYear(r.created_at)))
      // Add current year even if no one joined yet
      yearSet.add(getNovOctYear(now.toISOString()))
      const sortedYears = Array.from(yearSet).sort()

      // For each year, count ALL members who joined up to end of that year (cumulative)
      const getYearEnd = (yk: string): Date => {
        const startYear = parseInt(yk.split('-')[0])
        return new Date(startYear + 1, 10, 1) // Nov 1 of next year = end of this year
      }

      const chartRows = sortedYears.map(yk => {
        const yearEnd = getYearEnd(yk)
        const cutoff = yearEnd > now ? now : yearEnd // current year: use today
        const members = sorted.filter(r => new Date(r.created_at) < cutoff)
        return {
          year: yk,
          total: members.length,
          executive: members.filter(r => r.is_executive_member).length,
          regular: members.filter(r => !r.is_executive_member).length,
        }
      })
      setMemberChartData(chartRows)

      // Group payments by Nov-Oct year
      const payYearMap: Record<string, { membership: number; memberDonation: number; outsider: number }> = {}
      paymentRows.forEach(r => {
        const yk = getNovOctYear(r.donation_date)
        if (!payYearMap[yk]) payYearMap[yk] = { membership: 0, memberDonation: 0, outsider: 0 }
        const amt = Number(r.amount) || 0
        if (r.purpose === 'Executive Membership') payYearMap[yk].membership += amt
        else if (r.donor_name) payYearMap[yk].outsider += amt
        else if (!String(r.purpose || '').startsWith('Nomination Fee')) payYearMap[yk].memberDonation += amt
        // nomination fees excluded from chart
      })
      // Also add current year if missing
      const curYk = getNovOctYear(now.toISOString())
      if (!payYearMap[curYk]) payYearMap[curYk] = { membership: 0, memberDonation: 0, outsider: 0 }
      const sortedPayYears = Object.keys(payYearMap).sort()
      setAmountChartData(sortedPayYears.map(y => ({ year: y, ...payYearMap[y] })))
    })()

    // Birthday fetch — upcoming 30 days
    supabase.from('profiles').select('id, full_name, date_of_birth, profile_photo_url')
      .eq('account_status', 'active').not('date_of_birth', 'is', null)
      .then(({ data }) => {
        if (!data) return
        const today = new Date(); today.setHours(0, 0, 0, 0)
        const results = (data as any[]).map(m => {
          const dob = new Date(m.date_of_birth)
          const next = new Date(today.getFullYear(), dob.getMonth(), dob.getDate())
          if (next < today) next.setFullYear(today.getFullYear() + 1)
          const daysTo = Math.round((next.getTime() - today.getTime()) / 86400000)
          return { ...m, daysTo, isToday: daysTo === 0 }
        }).filter(m => m.daysTo <= 30).sort((a, b) => a.daysTo - b.daysTo)
        setBirthdayMembers(results)
      })
  }, [])

  async function handleApprove(member: Profile) {
    const { data: lastRow } = await supabase.from('profiles').select('member_id').not('member_id', 'is', null).order('member_id', { ascending: false }).limit(1)
    const lastNum = lastRow?.[0]?.member_id ? parseInt(lastRow[0].member_id.replace('ABGSPB/', ''), 10) : 0
    const nextNum = (isNaN(lastNum) ? 0 : lastNum) + 1
    const memberId = `ABGSPB/${String(nextNum).padStart(4, '0')}`

    const { error } = await supabaseAdmin.from('profiles').update({
      account_status: 'active',
      member_id: memberId,
      approved_by: user?.id,
      approved_at: new Date().toISOString(),
    }).eq('id', member.id)

    if (error) { toast.error('Failed: ' + error.message); return }
    toast.success(`${member.full_name} approved`)
    setPendingMembers(pendingMembers.filter((m) => m.id !== member.id))
    setStats((s) => ({ ...s, pending: s.pending - 1, total: s.total + 1 }))
  }

  async function handleReject(member: Profile) {
    if (!confirm(`Reject ${member.full_name}?`)) return
    const { error } = await supabase.rpc('delete_user_completely', { user_id: member.id })
    if (error) { toast.error('Failed'); return }
    toast.success('Rejected')
    setPendingMembers(pendingMembers.filter((m) => m.id !== member.id))
    setStats((s) => ({ ...s, pending: s.pending - 1 }))
  }

  const statCards = [
    // Row 1
    { icon: UserCheck, label: 'Governing Members', value: stats.governing, to: '/admin/members', gradient: 'from-violet-500 to-purple-600' },
    { icon: Crown, label: 'Executive Members', value: stats.executive, to: '/admin/members', gradient: 'from-amber-400 to-orange-500' },
    { icon: Users, label: 'Members', value: stats.regularMembers, to: '/admin/members', gradient: 'from-sky-500 to-blue-500' },
    { icon: Users, label: t('dashboard.totalMembers'), value: stats.total, to: '/admin/members', gradient: 'from-indigo-600 to-indigo-800' },
    { icon: UserCheck, label: t('dashboard.pendingApprovals'), value: stats.pending, to: '/admin/members/pending', gradient: 'from-red-500 to-rose-600' },
    { icon: Plus, label: 'New This Month', value: stats.newThisMonth, to: '/admin/members', gradient: 'from-emerald-500 to-green-600' },
    // Row 2
    { icon: IndianRupee, label: 'Member Donation', value: `₹${stats.donations.toLocaleString()}`, to: '/admin/payments', gradient: 'from-fuchsia-500 to-pink-600' },
    { icon: IndianRupee, label: 'Non-Member Donation', value: `₹${stats.outsiderDonations.toLocaleString()}`, to: '/admin/payments', gradient: 'from-teal-500 to-cyan-600' },
    { icon: Crown, label: 'Total Membership', value: `₹${stats.membershipAmount.toLocaleString()}`, to: '/admin/payments', gradient: 'from-yellow-400 to-amber-500' },
    { icon: Briefcase, label: 'Business Listings', value: stats.businesses, to: '/admin/business', gradient: 'from-cyan-500 to-blue-600' },
    { icon: Heart, label: 'Matrimonial Profiles', value: stats.matrimonial, to: '/admin/matrimonial', gradient: 'from-pink-600 to-rose-700' },
    { icon: Calendar, label: t('dashboard.totalEvents'), value: stats.events, to: '/admin/yearly-planner', gradient: 'from-lime-500 to-green-500' },
  ]

  const quickActions = [
    { icon: UserPlus, label: 'Add Member', to: '/admin/members/add', gradient: 'from-blue-500 to-indigo-600' },
    { icon: CreditCard, label: 'Record Payment', to: '/admin/payments/add', gradient: 'from-purple-500 to-violet-600' },
    { icon: Receipt, label: 'Record Expense', to: '/admin/expenses/add', gradient: 'from-red-500 to-orange-500' },
    { icon: CalendarPlus, label: 'Add Event', to: '/admin/yearly-planner/add', gradient: 'from-green-500 to-teal-600' },
    { icon: Store, label: 'Add Business', to: '/admin/business/add', gradient: 'from-cyan-500 to-blue-600' },
    { icon: Heart, label: 'Add Matrimonial', to: '/admin/matrimonial/add', gradient: 'from-pink-500 to-rose-600' },
  ]

  return (
    <div>
      <h1 className="text-3xl font-extrabold text-text-primary mb-4">{t('title')}</h1>

      {/* Stat Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-4">
        {statCards.map((card) => (
          <Link key={card.label} to={card.to} className={`bg-gradient-to-br ${card.gradient} rounded-xl p-4 hover:shadow-lg hover:scale-[1.02] transition-all flex flex-col items-center justify-center gap-2 text-center`}>
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <card.icon className="w-5 h-5 text-white" />
            </div>
            <p className="text-2xl font-bold text-white leading-none">{card.value}</p>
            <p className="text-sm font-semibold text-white/90 leading-tight">{card.label}</p>
          </Link>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-xl border border-border p-4 mb-4">
        <h2 className="text-sm font-semibold text-text-primary mb-3">Quick Actions</h2>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {quickActions.map((action) => (
            <Link key={action.label} to={action.to} className="flex flex-col items-center gap-3 py-5 bg-white border border-border rounded-xl hover:shadow-md hover:scale-[1.02] transition-all">
              <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${action.gradient} flex items-center justify-center shadow-sm`}>
                <action.icon className="w-5 h-5 text-white" />
              </div>
              <span className="text-xs font-bold text-gray-700">{action.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Forms & Subscribers */}
      <div className="bg-white rounded-xl border border-border p-4 mb-4">
        <h2 className="text-sm font-semibold text-text-primary mb-3">Forms & Subscribers</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { to: '/admin/forms', gradient: 'from-sky-500 to-blue-600', icon: MessageSquare, value: formStats.contacts, label: 'Contact Forms' },
            { to: '/admin/forms', gradient: 'from-violet-500 to-purple-600', icon: IndianRupee, value: formStats.donations, label: 'Donation Forms' },
            { to: '/admin/forms', gradient: 'from-amber-400 to-orange-500', icon: Lightbulb, value: formStats.suggestions, label: 'Suggestions' },
            { to: '/admin/subscribers', gradient: 'from-emerald-500 to-green-600', icon: Mail, value: formStats.subscribers, label: 'Subscribers' },
            { to: '/admin/subscribers', gradient: 'from-rose-500 to-red-600', icon: MailX, value: formStats.unsubscribed, label: 'Unsubscribed' },
          ].map((item) => (
            <Link key={item.label} to={item.to} className={`bg-gradient-to-br ${item.gradient} rounded-xl p-4 hover:opacity-90 hover:scale-[1.02] transition-all text-center flex flex-col items-center gap-1`}>
              <item.icon className="w-5 h-5 text-white/80 mb-1" />
              <p className="text-xl font-bold text-white">{item.value}</p>
              <p className="text-xs font-semibold text-white/80">{item.label}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* Birthday Section */}
      {birthdayMembers.length > 0 && (
        <div className="bg-white rounded-xl border border-border p-5 mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Cake className="w-5 h-5 text-pink-500" />
            <h2 className="text-base font-semibold text-text-primary">Upcoming Birthdays</h2>
            <span className="text-xs text-text-secondary ml-1">(next 30 days)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {birthdayMembers.map(m => (
              <div key={m.id} className={`flex items-center gap-3 p-3 rounded-xl border ${m.isToday ? 'bg-pink-50 border-pink-200' : 'bg-surface border-border'}`}>
                <div className="w-11 h-11 rounded-full overflow-hidden bg-primary/10 flex items-center justify-center shrink-0">
                  {m.profile_photo_url
                    ? <img src={m.profile_photo_url} alt="" className="w-11 h-11 rounded-full object-cover" />
                    : <User className="w-5 h-5 text-primary" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary truncate">{m.full_name}</p>
                  <p className="text-xs text-text-secondary">
                    {new Date(m.date_of_birth).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </p>
                  <p className={`text-xs font-medium mt-0.5 ${m.isToday ? 'text-pink-600' : 'text-primary'}`}>
                    {m.isToday ? '🎂 Today!' : `${m.daysTo} day${m.daysTo !== 1 ? 's' : ''} to go`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Year Comparison Charts */}
      {(memberChartData.length > 0 || amountChartData.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <MemberGrowthChart data={memberChartData} />
          <AmountChart data={amountChartData} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Registrations */}
        <div className="bg-white rounded-xl border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-text-primary">Pending Approvals</h2>
            <Link to="/admin/members/pending" className="text-xs text-primary hover:underline">View All</Link>
          </div>
          {pendingMembers.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-6">No pending approvals</p>
          ) : (
            <div className="space-y-2">
              {pendingMembers.map((m) => (
                <div key={m.id} className="flex items-center justify-between p-2.5 bg-surface rounded-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      {m.profile_photo_url ? (
                        <img src={m.profile_photo_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <User className="w-4 h-4 text-primary" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-primary truncate">{m.full_name}</p>
                      <p className="text-[11px] text-text-secondary truncate">{m.email}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button onClick={() => handleApprove(m)} aria-label="Approve member" className="p-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100" title="Approve">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleReject(m)} aria-label="Reject member" className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100" title="Reject">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Events */}
        <div className="bg-white rounded-xl border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-text-primary">Upcoming Events</h2>
            <Link to="/admin/yearly-planner" className="text-xs text-primary hover:underline">View All</Link>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-6">No upcoming events</p>
          ) : (
            <div className="space-y-2">
              {upcomingEvents.map((event) => {
                const d = new Date(event.event_date)
                return (
                  <Link key={event.id} to={`/events/${event.id}`} className="flex items-center gap-3 p-2.5 bg-surface rounded-lg hover:bg-gray-100 transition-colors">
                    <div className="w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-lg flex flex-col items-center justify-center text-white shrink-0">
                      <p className="text-xs font-bold leading-none">{d.getDate()}</p>
                      <p className="text-[9px] uppercase">{d.toLocaleString('en', { month: 'short' })}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-text-primary truncate">{event.title_en}</p>
                      <div className="flex items-center gap-2 text-[11px] text-text-secondary mt-0.5">
                        <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" />{d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                        {event.location && <span className="flex items-center gap-0.5 truncate"><MapPin className="w-3 h-3" />{event.location}</span>}
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Payments */}
        <div className="bg-white rounded-xl border border-border p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-text-primary">Recent Payments</h2>
            <Link to="/admin/payments" className="text-xs text-primary hover:underline">View All</Link>
          </div>
          {recentPayments.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-6">No payments recorded</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-secondary border-b border-border">
                    <th className="pb-2 font-medium">Member</th>
                    <th className="pb-2 font-medium">Amount</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 font-medium">Type</th>
                    <th className="pb-2 font-medium">Method</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPayments.map((p) => (
                    <tr key={p.id} className="border-b border-border/50">
                      <td className="py-2 font-medium text-text-primary">
                        {(p as any).donor_name
                          ? <>{(p as any).donor_name} <span className="text-[10px] text-text-secondary font-normal">(outsider)</span></>
                          : p.profiles?.full_name}
                      </td>
                      <td className="py-2 font-semibold text-text-primary">₹{Number(p.amount).toLocaleString()}</td>
                      <td className="py-2 text-text-secondary">{formatDate(p.donation_date, 'en')}</td>
                      <td className="py-2">
                        {p.purpose === 'Executive Membership' ? (
                          <span className="bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded-full text-[10px] flex items-center gap-0.5 w-fit"><Crown className="w-2.5 h-2.5" /> Membership</span>
                        ) : p.purpose?.startsWith('Nomination Fee') ? (
                          <span className="bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded-full text-[10px]">Nomination</span>
                        ) : p.purpose?.toLowerCase().includes('souvenir') ? (
                          <span className="bg-violet-50 text-violet-700 px-1.5 py-0.5 rounded-full text-[10px]">Souvenir</span>
                        ) : (
                          <span className="bg-green-50 text-green-700 px-1.5 py-0.5 rounded-full text-[10px]">Donation</span>
                        )}
                      </td>
                      <td className="py-2 text-text-secondary">{p.payment_method || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>


    </div>
  )
}

function MemberGrowthChart({ data }: { data: { year: string; total: number; executive: number; regular: number }[] }) {
  const maxVal = Math.max(...data.map(d => d.total), 1)

  const legend = [
    { color: '#6366f1', label: 'Total Members' },
    { color: '#f97316', label: 'Executive Members' },
    { color: '#22c55e', label: 'Members' },
  ]

  return (
    <div className="bg-white rounded-xl border border-border p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-text-primary">Total Members by Year (Nov–Oct)</h3>
        <div className="flex flex-wrap gap-3 mt-1">
          {legend.map(l => (
            <span key={l.label} className="flex items-center gap-1 text-xs text-text-secondary">
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex items-end gap-2 h-36">
        {data.map((d, i) => {
          const hTotal = maxVal > 0 ? (d.total     / maxVal) * 100 : 0
          const hExec  = maxVal > 0 ? (d.executive / maxVal) * 100 : 0
          const hReg   = maxVal > 0 ? (d.regular   / maxVal) * 100 : 0
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-0.5 group relative min-w-0">
              <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] rounded px-2 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 whitespace-nowrap">
                <div className="font-semibold mb-1">{d.year}</div>
                <div style={{ color: '#a5b4fc' }}>Total: {d.total}</div>
                <div style={{ color: '#fdba74' }}>Executive: {d.executive}</div>
                <div style={{ color: '#86efac' }}>Members: {d.regular}</div>
              </div>
              <div className="w-full flex items-end justify-center gap-0.5 h-28">
                <div className="w-4 rounded-t transition-all" style={{ height: `${hTotal}%`, background: '#6366f1', minHeight: d.total     > 0 ? 3 : 0 }} />
                <div className="w-4 rounded-t transition-all" style={{ height: `${hExec}%`,  background: '#f97316', minHeight: d.executive > 0 ? 3 : 0 }} />
                <div className="w-4 rounded-t transition-all" style={{ height: `${hReg}%`,   background: '#22c55e', minHeight: d.regular   > 0 ? 3 : 0 }} />
              </div>
              <span className="text-[9px] text-text-secondary truncate w-full text-center">{d.year}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AmountChart({ data }: { data: { year: string; membership: number; memberDonation: number; outsider: number }[] }) {
  const fmt = (v: number) => v >= 100000 ? `₹${(v/100000).toFixed(1)}L` : v >= 1000 ? `₹${(v/1000).toFixed(0)}k` : `₹${v}`
  const maxVal = Math.max(...data.map(d => d.membership + d.memberDonation + d.outsider), 1)
  const legend = [
    { color: '#8b5cf6', label: 'Membership' },
    { color: '#f97316', label: 'Member Donation' },
    { color: '#06b6d4', label: 'Non-Member Donation' },
  ]
  return (
    <div className="bg-white rounded-xl border border-border p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-text-primary">Amount Received by Year (Nov–Oct)</h3>
        <div className="flex flex-wrap gap-3 mt-1">
          {legend.map(l => (
            <span key={l.label} className="flex items-center gap-1 text-xs text-text-secondary">
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      </div>
      <div className="flex items-end gap-2 h-36">
        {data.map((d, i) => {
          const total = d.membership + d.memberDonation + d.outsider
          const hM = maxVal > 0 ? (d.membership     / maxVal) * 100 : 0
          const hD = maxVal > 0 ? (d.memberDonation / maxVal) * 100 : 0
          const hO = maxVal > 0 ? (d.outsider       / maxVal) * 100 : 0
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-0.5 group relative min-w-0">
              <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] rounded px-2 py-1.5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 whitespace-nowrap">
                <div className="font-semibold mb-1">{d.year}</div>
                <div className="text-gray-300">Total: {fmt(total)}</div>
                <div style={{ color: '#c4b5fd' }}>Membership: {fmt(d.membership)}</div>
                <div style={{ color: '#fdba74' }}>Member Donation: {fmt(d.memberDonation)}</div>
                <div style={{ color: '#67e8f9' }}>Non-Member: {fmt(d.outsider)}</div>
              </div>
              <div className="w-full flex items-end justify-center gap-0.5 h-28">
                <div className="w-4 rounded-t" style={{ height: `${hM}%`, background: '#8b5cf6', minHeight: d.membership     > 0 ? 3 : 0 }} />
                <div className="w-4 rounded-t" style={{ height: `${hD}%`, background: '#f97316', minHeight: d.memberDonation > 0 ? 3 : 0 }} />
                <div className="w-4 rounded-t" style={{ height: `${hO}%`, background: '#06b6d4', minHeight: d.outsider       > 0 ? 3 : 0 }} />
              </div>
              <span className="text-[9px] text-text-secondary truncate w-full text-center">{d.year}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

