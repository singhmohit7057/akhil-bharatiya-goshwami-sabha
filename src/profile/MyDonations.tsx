import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Crown, IndianRupee, Vote } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { formatDate } from '../lib/utils'
import { generatePaymentReceiptPdf } from '../lib/receiptPdf'

import type { Donation } from '../types'
import { Spinner } from '../components/ui/Spinner'

const MEMBERSHIP_FEE = 1100

interface MembershipPayment {
  id: string
  amount: number
  donation_date: string
  membership_start_date: string | null
  payment_method: string | null
  transaction_id: string | null
  valid_until: string
}

function generateReceipt(donation: Donation, profileName: string, _type: 'donation' | 'membership', memberId?: string, memberEmail?: string, membershipStartDate?: string, membershipEndDate?: string) {
  generatePaymentReceiptPdf({
    id: donation.id,
    amount: donation.amount,
    donation_date: donation.donation_date,
    purpose: donation.purpose,
    payment_method: donation.payment_method,
    transaction_id: donation.transaction_id,
    memberName: profileName,
    memberId,
    memberEmail,
    membershipStartDate,
    membershipEndDate,
  })
}


export function MyDonations() {
  const { t, i18n } = useTranslation('profile')
  const lang = i18n.language
  const { profile } = useAuth()
  const [donations, setDonations] = useState<Donation[]>([])
  const [membershipPayments, setMembershipPayments] = useState<MembershipPayment[]>([])
  const [referralPayments, setReferralPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'donations' | 'membership' | 'referral' | 'nomination'>('donations')
  const [nominationPayments, setNominationPayments] = useState<Donation[]>([])

  useEffect(() => {
    if (!profile) return
    supabase
      .from('donations')
      .select('*')
      .eq('user_id', profile.id)
      .is('donor_name', null)
      .order('donation_date', { ascending: false })
      .then(({ data }) => {
        const all = (data as Donation[]) || []
        const nominations = all.filter((d) => d.purpose?.startsWith('Nomination Fee'))
        const general = all.filter((d) => d.purpose !== 'Executive Membership' && !d.purpose?.startsWith('Nomination Fee'))
        setNominationPayments(nominations)
        const membership = all
          .filter((d) => d.purpose === 'Executive Membership')
          .map((d) => {
            const startDate = (d as any).membership_start_date || d.donation_date
            const dt = new Date(startDate); dt.setFullYear(dt.getFullYear() + 1); dt.setDate(dt.getDate() - 1)
            return {
              id: d.id,
              amount: Number(d.amount),
              donation_date: d.donation_date,
              membership_start_date: (d as any).membership_start_date || null,
              payment_method: d.payment_method,
              transaction_id: d.transaction_id,
              valid_until: dt.toISOString().split('T')[0],
            }
          })
        setDonations(general)
        setMembershipPayments(membership)
        // Fetch referral payments (outsider donations where this member was the reference)
        supabase.from('donations')
          .select('*')
          .eq('reference_member_id', profile.id)
          .order('donation_date', { ascending: false })
          .then(({ data: refData }) => {
            setReferralPayments((refData as any[]) || [])
            setLoading(false)
          })
        if (!profile.id) setLoading(false)
      })
  }, [profile])

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>

  const membershipTotal = membershipPayments.reduce((sum, m) => sum + Number(m.amount), 0)
  const donationTotal = donations.reduce((sum, d) => sum + Number(d.amount), 0)
  const referralTotal = referralPayments.reduce((sum, d) => sum + Number(d.amount), 0)
  const nominationTotal = nominationPayments.reduce((sum, d) => sum + Number(d.amount), 0)
  // totalDonations kept for potential future use
  const _totalDonations = donationTotal + membershipTotal; void _totalDonations

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 mb-1">
            <IndianRupee className="w-4 h-4 text-primary" />
            <p className="text-xs text-text-secondary">Total Donation</p>
          </div>
          <p className="text-xl font-bold text-text-primary">&#8377;{donationTotal.toLocaleString()}</p>
          <p className="text-[10px] text-text-secondary mt-0.5">{donations.length} donation{donations.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="bg-white rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 mb-1">
            <IndianRupee className="w-4 h-4 text-green-600" />
            <p className="text-xs text-text-secondary">Referral Contribution</p>
          </div>
          <p className="text-xl font-bold text-green-700">&#8377;{referralTotal.toLocaleString()}</p>
          <p className="text-[10px] text-text-secondary mt-0.5">{referralPayments.length} outsider payment{referralPayments.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="bg-white rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 mb-1">
            <Crown className="w-4 h-4 text-amber-500" />
            <p className="text-xs text-text-secondary">Membership Contribution</p>
          </div>
          <p className="text-xl font-bold text-amber-600">&#8377;{membershipTotal.toLocaleString()}</p>
          <p className="text-[10px] text-text-secondary mt-0.5">{membershipPayments.length} payment{membershipPayments.length !== 1 ? 's' : ''}</p>
        </div>
        {nominationPayments.length > 0 && (
          <div className="bg-white rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-1">
              <Vote className="w-4 h-4 text-violet-500" />
              <p className="text-xs text-text-secondary">Nomination Fees</p>
            </div>
            <p className="text-xl font-bold text-violet-600">&#8377;{nominationTotal.toLocaleString()}</p>
            <p className="text-[10px] text-text-secondary mt-0.5">{nominationPayments.length} payment{nominationPayments.length !== 1 ? 's' : ''}</p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab('donations')}
          className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
            tab === 'donations' ? 'bg-primary text-white' : 'bg-white border border-border text-text-secondary hover:border-primary/30'
          }`}
        >
          Donations ({donations.length})
        </button>
        <button
          onClick={() => setTab('membership')}
          className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
            tab === 'membership' ? 'bg-primary text-white' : 'bg-white border border-border text-text-secondary hover:border-primary/30'
          }`}
        >
          <Crown className="w-3.5 h-3.5" /> Membership History ({membershipPayments.length})
        </button>
        {referralPayments.length > 0 && (
          <button
            onClick={() => setTab('referral')}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tab === 'referral' ? 'bg-primary text-white' : 'bg-white border border-border text-text-secondary hover:border-primary/30'
            }`}
          >
            <IndianRupee className="w-3.5 h-3.5" /> Referral Payments ({referralPayments.length})
          </button>
        )}
        {nominationPayments.length > 0 && (
          <button
            onClick={() => setTab('nomination')}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
              tab === 'nomination' ? 'bg-primary text-white' : 'bg-white border border-border text-text-secondary hover:border-primary/30'
            }`}
          >
            <Vote className="w-3.5 h-3.5" /> Nomination Fees ({nominationPayments.length})
          </button>
        )}
      </div>

      {/* Donations Tab */}
      {tab === 'donations' && (
        <div className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-base font-semibold text-text-primary mb-4">{t('donations.title')}</h2>

          {donations.length === 0 ? (
            <p className="text-text-secondary text-center py-8">{t('donations.noDonations')}</p>
          ) : (
            <div className="space-y-3">
              {donations.map((d) => (
                <div key={d.id} className="flex items-center justify-between p-4 bg-surface rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <IndianRupee className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary">&#8377;{Number(d.amount).toLocaleString()}</p>
                      <p className="text-xs text-text-secondary">
                        {d.purpose || 'General'} {d.payment_method ? `· ${d.payment_method}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-sm text-text-secondary">{formatDate(d.donation_date, lang)}</p>
                    <button
                      onClick={() => generateReceipt(d, profile?.full_name || '', 'donation', profile?.member_id || undefined, profile?.email || undefined)}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Receipt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Membership History Tab */}
      {tab === 'membership' && (
        <div className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-base font-semibold text-text-primary mb-2">Membership Payment History</h2>
          <p className="text-xs text-text-secondary mb-4">Executive membership fee: ₹{MEMBERSHIP_FEE.toLocaleString()} per year</p>

          {membershipPayments.length === 0 ? (
            <div className="text-center py-8">
              <Crown className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-text-secondary">No membership payments found.</p>
              <p className="text-xs text-text-secondary mt-1">Pay ₹{MEMBERSHIP_FEE.toLocaleString()} to become an Executive Member.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {membershipPayments.map((mp, _index) => {
                const isActive = new Date(mp.valid_until) >= new Date()
                return (
                  <div key={mp.id} className={`p-4 rounded-lg border ${isActive ? 'bg-amber-50/50 border-amber-200' : 'bg-surface border-transparent'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isActive ? 'bg-amber-100' : 'bg-gray-100'}`}>
                          <Crown className={`w-5 h-5 ${isActive ? 'text-amber-600' : 'text-gray-400'}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-text-primary">&#8377;{mp.amount.toLocaleString()}</p>
                            {isActive ? (
                              <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Active</span>
                            ) : (
                              <span className="text-[10px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full font-medium">Expired</span>
                            )}
                          </div>
                          <p className="text-xs text-text-secondary mt-0.5">
                            {formatDate(mp.membership_start_date || mp.donation_date, lang)} → {formatDate(mp.valid_until, lang)}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {mp.payment_method || 'Payment'} {mp.transaction_id ? `· ${mp.transaction_id}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => generateReceipt(
                          { id: mp.id, user_id: profile?.id || '', amount: mp.amount, donation_date: mp.donation_date, purpose: 'Executive Membership', receipt_url: null, payment_method: mp.payment_method, transaction_id: mp.transaction_id, notes: null, recorded_by: null, created_at: mp.donation_date } as Donation,
                          profile?.full_name || '',
                          'membership',
                          profile?.member_id || undefined,
                          profile?.email || undefined,
                          mp.membership_start_date || undefined,
                          mp.valid_until,
                        )}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/5 transition-colors shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" /> Receipt
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Nomination Fees Tab */}
      {tab === 'nomination' && (
        <div className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-base font-semibold text-text-primary mb-4">Nomination Fees</h2>
          <div className="space-y-3">
            {nominationPayments.map((d) => (
              <div key={d.id} className="flex items-center justify-between p-4 bg-violet-50 rounded-lg border border-violet-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-violet-100 rounded-lg flex items-center justify-center">
                    <Vote className="w-5 h-5 text-violet-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-text-primary">&#8377;{Number(d.amount).toLocaleString()}</p>
                    <p className="text-xs text-text-secondary">{d.purpose}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-sm text-text-secondary">{formatDate(d.donation_date, lang)}</p>
                  <button
                    onClick={() => generateReceipt(d, profile?.full_name || '', 'donation', profile?.member_id || undefined, profile?.email || undefined)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> Receipt
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Referral Payments Tab */}
      {tab === 'referral' && (
        <div className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-base font-semibold text-text-primary mb-1">Referral Payments</h2>
          <p className="text-xs text-text-secondary mb-4">Outsider donations made through your reference</p>

          {referralPayments.length === 0 ? (
            <p className="text-text-secondary text-center py-8">No referral payments found.</p>
          ) : (
            <div className="space-y-3">
              {referralPayments.map((d: any) => (
                <div key={d.id} className="flex items-center justify-between p-4 bg-surface rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <IndianRupee className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary">
                        {d.donor_name || 'Unknown Donor'}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {d.purpose || 'General Donation'} · {d.payment_method || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-bold text-green-600">₹{Number(d.amount).toLocaleString()}</p>
                      <p className="text-xs text-text-secondary">{formatDate(d.donation_date, lang)}</p>
                    </div>
                    <button
                      onClick={() => generatePaymentReceiptPdf({
                        id: d.id,
                        amount: d.amount,
                        donation_date: d.donation_date,
                        purpose: d.purpose,
                        payment_method: d.payment_method,
                        transaction_id: d.transaction_id || null,
                        memberName: d.donor_name || 'Donor',
                        nameLabel: 'Name',
                        referenceName: profile?.full_name || undefined,
                      })}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary border border-primary/30 rounded-lg hover:bg-primary/5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Receipt
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-border text-xs text-text-secondary">
                <span>Total via your reference</span>
                <span className="font-semibold text-text-primary">₹{referralPayments.reduce((s, d) => s + Number(d.amount), 0).toLocaleString()}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
