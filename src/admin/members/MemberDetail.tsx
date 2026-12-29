import { useEffect, useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { ArrowLeft, User, Shield, Camera, Plus, Edit2, Trash2, X, Users, Eye, EyeOff, KeyRound, IndianRupee, Crown, Download, Briefcase } from 'lucide-react'
import { generateMemberProfilePdf } from '../../lib/receiptPdf'
import { supabase } from '../../lib/supabase'
import { logAction } from '../../lib/adminLog'
import { useAuth } from '../../hooks/useAuth'
import { formatDate, compressImage, getDisplayRole } from '../../lib/utils'
import { transliterateToHindi } from '../../lib/transliterate'
import type { Profile, MemberRole, FamilyMember, FamilyRelation, Gender, BusinessDetail } from '../../types'
import { FAMILY_RELATIONS } from '../../types'
import { useDesignations } from '../../hooks/useDesignations'
import { Spinner } from '../../components/ui/Spinner'
import { DateInput } from '../../components/ui/DateInput'

export function MemberDetail() {
  const { id } = useParams()
  const { t, i18n } = useTranslation('admin')
  const lang = i18n.language
  const { isSuperAdmin } = useAuth()
  const superAdmin = isSuperAdmin()
  const { designations } = useDesignations()
  const [member, setMember] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedRole, setSelectedRole] = useState<MemberRole>('member')

  // Profile edit
  const [saving, setSaving] = useState(false)
  const [revokeWarning, setRevokeWarning] = useState<{ payments: number; latest: string; amount: number; validTill: string | null } | null>(null)
  const [revokeLoading, setRevokeLoading] = useState(false)
  const [showGrantForm, setShowGrantForm] = useState(false)
  const [grantStartDate, setGrantStartDate] = useState(new Date().toISOString().split('T')[0])
  const [grantLoading, setGrantLoading] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const hiManuallyEdited = useRef(false)
  const [form, setForm] = useState({
    full_name: '', full_name_hi: '', phone: '', gender: '', date_of_birth: '',
    gotra: '', caste: '', address: '', village_address: '', city: '', state: '', pincode: '',
    member_since: '', father_name: '', mother_name: '', marital_status: '',
  })

  // Family members
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([])
  const [businessDetail, setBusinessDetail] = useState<BusinessDetail | null>(null)
  const [memberPayments, setMemberPayments] = useState<any[]>([])
  const [showFamilyForm, setShowFamilyForm] = useState(false)
  const [editingFamily, setEditingFamily] = useState<FamilyMember | null>(null)
  const [savingFamily, setSavingFamily] = useState(false)
  const [familyForm, setFamilyForm] = useState({
    name: '', name_hi: '', relation: '' as FamilyRelation | '', date_of_birth: '', gender: '' as Gender | '', occupation: '',
  })

  useEffect(() => {
    if (!id) return
    fetchMember()
  }, [id])

  async function fetchMember() {
    const memberId = id!.replace('-', '/')
    let { data } = await supabase.from('profiles').select('*').eq('member_id', memberId).single()
    if (!data) {
      const res = await supabase.from('profiles').select('*').eq('id', id).single()
      data = res.data
    }
    if (data) {
      const m = data as Profile
      setMember(m)
      setSelectedRole(m.role)
      fetchFamilyMembers(m.id)
      supabase.from('donations').select('*, ref:profiles!donations_reference_member_id_fkey(full_name)').eq('user_id', m.id).order('donation_date', { ascending: false })
        .then(({ data }) => setMemberPayments(data || []))
      supabase.from('business_details').select('*').eq('user_id', m.id).maybeSingle()
        .then(({ data }) => setBusinessDetail(data as BusinessDetail | null))
      setForm({
        full_name: m.full_name || '',
        full_name_hi: m.full_name_hi || (m.full_name ? transliterateToHindi(m.full_name) : ''),
        phone: m.phone || '',
        gender: m.gender || '',
        date_of_birth: m.date_of_birth || '',
        gotra: m.gotra || '',
        caste: (m as any).caste || '',
        address: m.address || '',
        village_address: (m as any).village_address || '',
        city: m.city || '',
        father_name: (m as any).father_name || '',
        mother_name: (m as any).mother_name || '',
        marital_status: (m as any).marital_status || '',
        state: m.state || '',
        pincode: m.pincode || '',
        member_since: (m as any).member_since || m.created_at?.split('T')[0] || '',
      })
    }
    setLoading(false)
  }

  async function fetchFamilyMembers(userId?: string) {
    const uid = userId || member?.id
    if (!uid) return
    const { data } = await supabase.from('family_members').select('*').eq('user_id', uid).order('created_at')
    setFamilyMembers((data as FamilyMember[]) || [])
  }

  function updateField(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault()
    if (!member) return
    setSaving(true)
    const { error } = await supabase.from('profiles').update({
      full_name: form.full_name,
      full_name_hi: form.full_name_hi || null,
      phone: form.phone || null,
      gender: form.gender || null,
      date_of_birth: form.date_of_birth || null,
      gotra: form.gotra || null,
      caste: form.caste || null,
      address: form.address || null,
      village_address: form.village_address || null,
      city: form.city || null,
      state: form.state || null,
      pincode: form.pincode || null,
      member_since: form.member_since || null,
      father_name: form.father_name || null,
      mother_name: form.mother_name || null,
      marital_status: form.marital_status || null,
      role: selectedRole,
    }).eq('id', member.id)

    if (error) { toast.error('Failed to update profile'); setSaving(false); return }
    logAction('update', 'member', form.full_name, member.id, `Role: ${selectedRole}`)
    toast.success('Profile updated')
    setMember({ ...member, ...form, role: selectedRole } as Profile)
    setSaving(false)
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !member) return
    if (file.size > 10 * 1024 * 1024) { toast.error('Photo must be under 10MB'); return }
    setPhotoPreview(URL.createObjectURL(file))
    setUploadingPhoto(true)
    const compressed = await compressImage(file, 400, 0.85)
    const path = `${member.id}.jpg`
    const { error: uploadError } = await supabase.storage.from('profile-photos').upload(path, compressed, { upsert: true })
    if (uploadError) { toast.error('Failed to upload photo'); setPhotoPreview(null); setUploadingPhoto(false); return }
    const { data: urlData } = supabase.storage.from('profile-photos').getPublicUrl(path)
    await supabase.from('profiles').update({ profile_photo_url: urlData.publicUrl }).eq('id', member.id)
    setMember({ ...member, profile_photo_url: urlData.publicUrl })
    toast.success('Photo updated!')
    setUploadingPhoto(false)
  }


  // Family member CRUD
  function resetFamilyForm() {
    setFamilyForm({ name: '', name_hi: '', relation: '', date_of_birth: '', gender: '', occupation: '' })
    setEditingFamily(null)
    setShowFamilyForm(false)
  }

  function startEditFamily(fm: FamilyMember) {
    setFamilyForm({
      name: fm.name, name_hi: fm.name_hi || '', relation: fm.relation,
      date_of_birth: fm.date_of_birth || '', gender: fm.gender || '', occupation: fm.occupation || '',
    })
    setEditingFamily(fm)
    setShowFamilyForm(true)
  }

  async function handleFamilySave(e: React.FormEvent) {
    e.preventDefault()
    if (!member) return
    setSavingFamily(true)

    if (editingFamily) {
      const { error } = await supabase.from('family_members').update({
        name: familyForm.name,
        name_hi: familyForm.name_hi || null,
        relation: familyForm.relation,
        date_of_birth: familyForm.date_of_birth || null,
        gender: familyForm.gender || null,
        occupation: familyForm.occupation || null,
      }).eq('id', editingFamily.id)
      if (error) { toast.error('Failed to update'); setSavingFamily(false); return }
      toast.success('Family member updated')
    } else {
      const { error } = await supabase.from('family_members').insert({
        user_id: member.id,
        name: familyForm.name,
        name_hi: familyForm.name_hi || null,
        relation: familyForm.relation,
        date_of_birth: familyForm.date_of_birth || null,
        gender: familyForm.gender || null,
        occupation: familyForm.occupation || null,
      })
      if (error) { toast.error('Failed to add'); setSavingFamily(false); return }
      toast.success('Family member added')
    }

    resetFamilyForm()
    setSavingFamily(false)
    fetchFamilyMembers()
  }

  async function handleFamilyDelete(fmId: string) {
    if (!confirm('Remove this family member?')) return
    const { error } = await supabase.from('family_members').delete().eq('id', fmId)
    if (error) { toast.error('Failed to delete'); return }
    toast.success('Removed')
    fetchFamilyMembers()
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>
  if (!member) return <div className="text-center py-20 text-text-secondary">Member not found</div>

  const inputClass = 'w-full px-3 py-2 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30'

  return (
    <div>
      <Link to="/admin/members" className="flex items-center gap-1 text-sm text-primary hover:underline mb-6">
        <ArrowLeft className="w-4 h-4" /> {t('common:buttons.back')}
      </Link>

      {/* Header */}
      <div className="bg-white rounded-xl border border-border p-6 mb-6">
        <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-4">
          <div
            onClick={() => superAdmin && fileInputRef.current?.click()}
            className={`relative w-16 h-16 rounded-full ${superAdmin ? 'cursor-pointer group' : ''}`}
          >
            <div className="w-16 h-16 rounded-full bg-primary/10 overflow-hidden flex items-center justify-center">
              {(photoPreview || member.profile_photo_url) ? (
                <img src={photoPreview || member.profile_photo_url || ''} alt="" className="w-16 h-16 rounded-full object-cover" />
              ) : (
                <User className="w-8 h-8 text-primary" />
              )}
            </div>
            {superAdmin && (
              <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </div>
            )}
            {uploadingPhoto && (
              <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />
          <div>
            <h1 className="text-xl font-bold text-text-primary">{member.full_name}</h1>
            <p className="text-sm text-text-secondary">{member.email} · {member.member_id || 'No ID'}</p>
            <div className="flex gap-2 mt-1">
              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">{getDisplayRole(member.role, member.is_executive_member)}</span>
              {member.is_executive_member && member.role === 'member' && (
                <span className="text-xs bg-amber-50 text-amber-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Shield className="w-3 h-3" /> Executive
                </span>
              )}
            </div>
          </div>
        </div>
          <button
            onClick={() => generateMemberProfilePdf({
              memberId: member.member_id || undefined,
              fullName: member.full_name,
              email: member.email || undefined,
              phone: member.phone || undefined,
              role: getDisplayRole(member.role, member.is_executive_member),
              isExecutive: member.is_executive_member,
              memberSince: (member as any).member_since || member.created_at?.split('T')[0],
              membershipEndDate: (member as any).membership_end_date || undefined,
              fatherName: (member as any).father_name || undefined,
              motherName: (member as any).mother_name || undefined,
              dob: member.date_of_birth || undefined,
              gender: member.gender || undefined,
              caste: (member as any).caste || undefined,
              gotra: member.gotra || undefined,
              maritalStatus: (member as any).marital_status || undefined,
              city: member.city || undefined,
              address: member.address || undefined,
              villageAddress: (member as any).village_address || undefined,
              photoUrl: member.profile_photo_url || undefined,
              familyMembers: familyMembers.map((fm) => ({ name: fm.name, relation: fm.relation, gender: fm.gender || undefined, dob: fm.date_of_birth || undefined, photoUrl: fm.photo_url || undefined })),
              payments: memberPayments.map((p: any) => ({ date: p.donation_date, purpose: p.purpose || 'General Donation', amount: Number(p.amount), mode: p.payment_method, donorName: p.donor_name || undefined, refName: p.ref?.full_name || undefined, remark: p.transaction_id || undefined })),
              business: businessDetail ? {
                isEmployed: businessDetail.is_employed,
                businessName: businessDetail.business_name || undefined,
                employerName: businessDetail.employer_name || undefined,
                sector: businessDetail.sector || undefined,
                designation: businessDetail.designation || undefined,
                gstNumber: businessDetail.gst_number || undefined,
                phone: businessDetail.phone || undefined,
                email: (businessDetail as any).email || undefined,
                description: businessDetail.description || undefined,
                address: businessDetail.location || undefined,
                website: businessDetail.has_website ? businessDetail.website || undefined : undefined,
                logoUrl: (businessDetail as any).logo_url || undefined,
                vcFrontUrl: (businessDetail as any).visiting_card_front || undefined,
                vcBackUrl: (businessDetail as any).visiting_card_back || undefined,
              } : null,
            })}
            className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20 transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Download Profile
          </button>
        </div>
      </div>

      {/* Read-only profile view for non-super-admin (viewer) */}
      {!superAdmin && (
        <div className="bg-white rounded-xl border border-border p-5 mb-6">
          <h2 className="font-semibold text-text-primary mb-1">Member Details</h2>
          {((member as any).member_since || member.created_at) && (
            <p className="text-xs text-text-secondary mb-4">
              Member Since: <span className="font-semibold text-text-primary">{(member as any).member_since || member.created_at?.split('T')[0]}</span>
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              { label: 'Name (English)', value: member.full_name },
              { label: 'Name (Hindi)', value: member.full_name_hi },
              { label: "Father's Name", value: (member as any).father_name },
              { label: "Mother's Name", value: (member as any).mother_name },
              { label: 'Date of Birth', value: member.date_of_birth ? formatDate(member.date_of_birth, lang) : null },
              { label: 'Gender', value: member.gender ? member.gender.charAt(0).toUpperCase() + member.gender.slice(1) : null },
              { label: 'Caste', value: (member as any).caste },
              { label: 'Gotra', value: member.gotra },
              { label: 'Phone', value: member.phone },
              { label: 'Email', value: member.email },
              { label: 'City', value: member.city },
              { label: 'Marital Status', value: (member as any).marital_status ? (member as any).marital_status.charAt(0).toUpperCase() + (member as any).marital_status.slice(1) : null },
            ].map((f) => (
              <div key={f.label}>
                <p className="text-xs text-text-secondary mb-0.5">{f.label}</p>
                <p className={`font-medium ${f.value ? 'text-text-primary' : 'text-text-secondary'}`}>{f.value || '—'}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Local Address</p>
              <p className={`font-medium ${member.address ? 'text-text-primary' : 'text-text-secondary'}`}>{member.address || '—'}</p>
            </div>
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Village Address</p>
              <p className={`font-medium ${(member as any).village_address ? 'text-text-primary' : 'text-text-secondary'}`}>{(member as any).village_address || '—'}</p>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Form */}
      {superAdmin && (
        <div className="bg-white rounded-xl border border-border p-6 mb-6">
          <h2 className="font-semibold text-text-primary mb-4">Edit Profile</h2>
          {/* Member Since */}
          <div className="mb-4 w-fit">
            <label className="block text-xs font-medium text-text-primary mb-1">Member Since</label>
            <DateInput value={form.member_since} onChange={(v) => updateField('member_since', v)} />
          </div>

          <form onSubmit={handleProfileSave} className="space-y-3">
            {/* Row 1: Name EN | Name Hindi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Name (English) * <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <input type="text" required value={form.full_name} onChange={(e) => {
                  updateField('full_name', e.target.value)
                  if (!hiManuallyEdited.current) updateField('full_name_hi', transliterateToHindi(e.target.value))
                }} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Name (Hindi)</label>
                <input type="text" value={form.full_name_hi} onChange={(e) => {
                  hiManuallyEdited.current = true
                  updateField('full_name_hi', e.target.value)
                }} className={inputClass} />
              </div>
            </div>
            {/* Row 1b: Father | Mother */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Father's Name</label>
                <input type="text" value={form.father_name} onChange={(e) => updateField('father_name', e.target.value)} placeholder="Father's full name" className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Mother's Name</label>
                <input type="text" value={form.mother_name} onChange={(e) => updateField('mother_name', e.target.value)} placeholder="Mother's full name" className={inputClass} />
              </div>
            </div>
            {/* Row 2: DOB | Gender */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Date of Birth <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <DateInput value={form.date_of_birth} onChange={(v) => updateField('date_of_birth', v)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Gender</label>
                <select value={form.gender} onChange={(e) => updateField('gender', e.target.value)} className={`${inputClass} bg-white`}>
                  <option value="">Select</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            {/* Row 3: Phone | Designation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Phone <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <input type="tel" value={form.phone} onChange={(e) => updateField('phone', e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Designation</label>
                <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value as MemberRole)} className={`${inputClass} bg-white`}>
                  {designations.map((d) => <option key={d.slug} value={d.slug}>{d.name_en}</option>)}
                </select>
              </div>
            </div>
            {/* Row 4: Caste | Gotra */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Caste <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <input type="text" value={form.caste} onChange={(e) => updateField('caste', e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Gotra <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <input type="text" value={form.gotra} onChange={(e) => updateField('gotra', e.target.value)} className={inputClass} />
              </div>
            </div>
            {/* Row 5: City | Marital Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">City <span className="text-text-secondary font-normal text-[10px]">(shown on ID card)</span></label>
                <input type="text" value={form.city} onChange={(e) => updateField('city', e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-text-primary mb-1">Marital Status</label>
                <select value={form.marital_status} onChange={(e) => updateField('marital_status', e.target.value)} className={`${inputClass} bg-white`}>
                  <option value="">Select</option>
                  <option value="unmarried">Unmarried</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                </select>
              </div>
            </div>
            {/* Row 6: Local Address */}
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">Local Address</label>
              <textarea value={form.address} onChange={(e) => updateField('address', e.target.value)} rows={2} className={inputClass} />
            </div>
            {/* Row 7: Village Address */}
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">Village Address</label>
              <textarea value={form.village_address} onChange={(e) => updateField('village_address', e.target.value)} rows={2} className={inputClass} />
            </div>
            <button type="submit" disabled={saving} className="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-dark disabled:opacity-50">
              {saving ? '...' : 'Save Profile'}
            </button>
          </form>
        </div>
      )}

      {/* Executive Status Toggle */}
      {superAdmin && (
        <div className="bg-white rounded-xl border border-border p-5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-semibold text-text-primary flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-500" /> Executive Membership
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {member.is_executive_member
                  ? (member as any).membership_end_date
                    ? `Active · expires ${(member as any).membership_end_date}`
                    : 'Active · no expiry date set'
                  : 'Not an executive member'}
              </p>
            </div>
            {member.is_executive_member && !revokeWarning && (
              <button
                onClick={async () => {
                  const { data: payments } = await supabase
                    .from('donations').select('amount, donation_date')
                    .eq('user_id', member.id).eq('purpose', 'Executive Membership')
                    .order('donation_date', { ascending: false })
                  const p = (payments || []) as any[]
                  setRevokeWarning({
                    payments: p.length,
                    latest: p[0]?.donation_date || '',
                    amount: p[0]?.amount || 0,
                    validTill: (member as any).membership_end_date || null,
                  })
                }}
                className="px-3 py-1.5 text-xs font-medium bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 transition-colors"
              >
                Revoke Executive Status
              </button>
            )}
            {!member.is_executive_member && !showGrantForm && (
              <button
                onClick={() => setShowGrantForm(true)}
                className="px-3 py-1.5 text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors"
              >
                Grant Executive Status
              </button>
            )}
          </div>

          {/* Grant Executive Status inline form */}
          {showGrantForm && !member.is_executive_member && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mt-2">
              <p className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4" /> Grant Executive Membership
              </p>
              <p className="text-xs text-amber-700 mb-3">
                This will activate executive status without a payment record. Used for honorary/special cases.
              </p>
              <div className="mb-3">
                <label className="block text-xs font-medium text-amber-800 mb-1">Membership Start Date</label>
                <input type="date" value={grantStartDate} onChange={(e) => setGrantStartDate(e.target.value)}
                  className="px-3 py-2 border border-amber-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-300" />
                {grantStartDate && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Valid for 1 year → expires {(() => { const d = new Date(grantStartDate); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return d.toISOString().split('T')[0] })()}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  disabled={grantLoading || !grantStartDate}
                  onClick={async () => {
                    setGrantLoading(true)
                    const endDate = new Date(grantStartDate)
                    endDate.setFullYear(endDate.getFullYear() + 1); endDate.setDate(endDate.getDate() - 1)
                    const roleUp = member.role === 'member' ? { role: 'executive_member' } : {}
                    const { error } = await supabase.from('profiles').update({
                      is_executive_member: true,
                      membership_start_date: grantStartDate,
                      membership_end_date: endDate.toISOString().split('T')[0],
                      ...roleUp,
                    }).eq('id', member.id)
                    if (error) { toast.error('Failed'); setGrantLoading(false); return }
                    logAction('update', 'member', member.full_name, member.id, `Executive status granted from ${grantStartDate} (no payment)`)
                    toast.success('Executive status granted')
                    setMember({ ...member, is_executive_member: true, ...(member.role === 'member' ? { role: 'executive_member' as MemberRole } : {}) })
                    setShowGrantForm(false)
                    setGrantLoading(false)
                  }}
                  className="px-4 py-1.5 bg-amber-600 text-white text-xs font-medium rounded-lg hover:bg-amber-700 disabled:opacity-50"
                >
                  {grantLoading ? 'Granting...' : 'Grant Status'}
                </button>
                <button onClick={() => setShowGrantForm(false)} className="px-4 py-1.5 border border-border text-xs font-medium rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Inline revoke confirmation */}
          {revokeWarning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mt-2">
              <div className="flex items-start gap-3 mb-3">
                <Shield className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  {revokeWarning.payments > 0 ? (
                    <>
                      <p className="text-sm font-semibold text-amber-800">
                        {member.full_name} has {revokeWarning.payments} membership payment{revokeWarning.payments > 1 ? 's' : ''}
                      </p>
                      <p className="text-xs text-amber-700 mt-1">Latest: ₹{revokeWarning.amount.toLocaleString()} on {revokeWarning.latest}</p>
                      {revokeWarning.validTill
                        ? <p className="text-xs text-amber-700">Membership valid till: {revokeWarning.validTill}</p>
                        : <p className="text-xs text-amber-700">No expiry date set on this membership</p>
                      }
                      <p className="text-xs text-amber-700 mt-2">Revoking will remove executive status despite the payment record.</p>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-amber-800">No payment records found. Safe to revoke.</p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={revokeLoading}
                  onClick={async () => {
                    setRevokeLoading(true)
                    const roleRevert = member.role === 'executive_member' ? { role: 'member' as MemberRole } : {}
                    const { error } = await supabase.from('profiles').update({
                      is_executive_member: false, membership_start_date: null, membership_end_date: null, ...roleRevert,
                    }).eq('id', member.id)
                    if (error) { toast.error('Failed'); setRevokeLoading(false); return }
                    logAction('update', 'member', member.full_name, member.id, 'Executive status revoked')
                    toast.success('Executive status revoked')
                    setMember({ ...member, is_executive_member: false, ...roleRevert })
                    setRevokeWarning(null)
                    setRevokeLoading(false)
                  }}
                  className="px-4 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {revokeLoading ? 'Revoking...' : 'Yes, Revoke'}
                </button>
                <button onClick={() => setRevokeWarning(null)} className="px-4 py-1.5 border border-border text-xs font-medium rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reset Password */}
      {superAdmin && (
        <div className="bg-white rounded-xl border border-border p-6 mb-6">
          <h2 className="font-semibold text-text-primary mb-4 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" /> Reset Password
          </h2>
          <form onSubmit={async (e) => {
            e.preventDefault()
            if (newPassword.length < 6) { toast.error('Password must be at least 6 characters'); return }
            setSavingPassword(true)
            const { error } = await supabase.rpc('admin_reset_password', { target_user_id: member!.id, new_password: newPassword })
            if (error) { toast.error('Failed: ' + error.message); setSavingPassword(false); return }
            toast.success('Password updated successfully')
            setNewPassword('')
            setSavingPassword(false)
          }} className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium text-text-primary mb-1">New Password</label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className={`${inputClass} pr-10`}
                />
                <button type="button" onClick={() => setShowNewPassword(!showNewPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary">
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={savingPassword} className="px-5 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50 shrink-0">
              {savingPassword ? '...' : 'Reset Password'}
            </button>
          </form>
        </div>
      )}


      {/* Family Members */}
      <div className="bg-white rounded-xl border border-border p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-text-primary flex items-center gap-2">
            <Users className="w-4 h-4" /> Family Members
          </h2>
          {superAdmin && !showFamilyForm && (
            <button onClick={() => setShowFamilyForm(true)} className="flex items-center gap-1.5 px-4 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary-dark">
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          )}
        </div>

        {/* Add/Edit Form */}
        {showFamilyForm && superAdmin && (
          <div className="bg-surface rounded-lg p-4 mb-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-semibold text-text-primary">{editingFamily ? 'Edit Family Member' : 'Add Family Member'}</h3>
              <button onClick={resetFamilyForm} aria-label="Close form"><X className="w-4 h-4 text-text-secondary" /></button>
            </div>
            <form onSubmit={handleFamilySave} className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Name *</label>
                  <input type="text" required value={familyForm.name} onChange={(e) => setFamilyForm({ ...familyForm, name: e.target.value })} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Name (Hindi)</label>
                  <input type="text" value={familyForm.name_hi} onChange={(e) => setFamilyForm({ ...familyForm, name_hi: e.target.value })} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Relation *</label>
                  <select required value={familyForm.relation} onChange={(e) => setFamilyForm({ ...familyForm, relation: e.target.value as FamilyRelation })} className={`${inputClass} bg-white`}>
                    <option value="">Select</option>
                    {FAMILY_RELATIONS.map((r) => (
                      <option key={r.value} value={r.value}>{lang === 'hi' ? r.label_hi : r.label_en}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Gender</label>
                  <select value={familyForm.gender} onChange={(e) => setFamilyForm({ ...familyForm, gender: e.target.value as Gender })} className={`${inputClass} bg-white`}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Date of Birth</label>
                  <DateInput value={familyForm.date_of_birth} onChange={(v) => setFamilyForm({ ...familyForm, date_of_birth: v })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-primary mb-1">Occupation</label>
                  <input type="text" value={familyForm.occupation} onChange={(e) => setFamilyForm({ ...familyForm, occupation: e.target.value })} className={inputClass} />
                </div>
              </div>
              <button type="submit" disabled={savingFamily} className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary-dark disabled:opacity-50">
                {savingFamily ? '...' : editingFamily ? 'Update' : 'Add Member'}
              </button>
            </form>
          </div>
        )}

        {/* Family List */}
        {familyMembers.length === 0 ? (
          <p className="text-center py-6 text-sm text-text-secondary">No family members added.</p>
        ) : (
          <div className="space-y-2">
            {familyMembers.map((fm) => (
              <div key={fm.id} className="flex items-center justify-between p-3 bg-surface rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden">
                    {fm.photo_url ? (
                      <img src={fm.photo_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                    ) : (
                      <User className="w-4 h-4 text-primary" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{fm.name}</p>
                    <p className="text-xs text-text-secondary capitalize">
                      {fm.relation}{fm.gender ? ` · ${fm.gender}` : ''}{fm.occupation ? ` · ${fm.occupation}` : ''}
                      {fm.date_of_birth ? ` · ${formatDate(fm.date_of_birth, lang)}` : ''}
                    </p>
                  </div>
                </div>
                {superAdmin && (
                  <div className="flex gap-1">
                    <button onClick={() => startEditFamily(fm)} className="p-1.5 text-text-secondary hover:text-primary"><Edit2 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleFamilyDelete(fm.id)} className="p-1.5 text-text-secondary hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Business / Job Details */}
      <div className="bg-white rounded-xl border border-border p-6 mb-6">
        <h2 className="font-semibold text-text-primary flex items-center gap-2 mb-4">
          <Briefcase className="w-4 h-4 text-primary" />
          {businessDetail ? (businessDetail.is_employed ? 'Job Details' : 'Business Details') : 'Job / Business Details'}
        </h2>
        {!businessDetail ? (
          <p className="text-sm text-text-secondary text-center py-4">No job or business details added by this member.</p>
        ) : (
          <div className="space-y-3 text-sm">
            {/* Type */}
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Type</p>
              <p className="font-medium text-text-primary">{businessDetail.is_employed ? 'Employed' : 'Business / Self-Employed'}</p>
            </div>
            {/* Business Name | Sector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-text-secondary mb-0.5">{businessDetail.is_employed ? 'Employer' : 'Business Name'}</p>
                <p className="font-medium text-text-primary">{(businessDetail.is_employed ? businessDetail.employer_name : businessDetail.business_name) || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-0.5">Sector</p>
                <p className="font-medium text-text-primary">{businessDetail.sector || '—'}</p>
              </div>
            </div>
            {/* Designation | GST */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-text-secondary mb-0.5">Designation</p>
                <p className="font-medium text-text-primary">{businessDetail.designation || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-0.5">GST Number</p>
                <p className="font-medium text-text-primary">{businessDetail.gst_number || '—'}</p>
              </div>
            </div>
            {/* Phone | Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-text-secondary mb-0.5">Work Phone</p>
                <p className="font-medium text-text-primary">{businessDetail.phone || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-text-secondary mb-0.5">Work Email</p>
                <p className="font-medium text-text-primary">{(businessDetail as any).email || '—'}</p>
              </div>
            </div>
            {/* Description */}
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Description</p>
              <p className="font-medium text-text-primary">{businessDetail.description || '—'}</p>
            </div>
            {/* Address */}
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Address</p>
              <p className="font-medium text-text-primary">{businessDetail.location || '—'}</p>
            </div>
            {/* Website */}
            <div>
              <p className="text-xs text-text-secondary mb-0.5">Website</p>
              {businessDetail.website && businessDetail.has_website
                ? <a href={businessDetail.website} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">{businessDetail.website}</a>
                : <p className="font-medium text-text-primary">—</p>}
            </div>
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="bg-white rounded-xl border border-border p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-text-primary flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-primary" /> Payment History
          </h2>
          <span className="text-xs text-text-secondary">{memberPayments.length} record{memberPayments.length !== 1 ? 's' : ''}</span>
        </div>
        {memberPayments.length === 0 ? (
          <p className="text-sm text-text-secondary text-center py-4">No payments recorded.</p>
        ) : (
          <div className="space-y-2">
            {memberPayments.map((p: any) => (
              <div key={p.id} className="flex items-center gap-3 p-3 bg-surface rounded-lg">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${p.purpose === 'Executive Membership' ? 'bg-amber-50' : String(p.purpose || '').startsWith('Nomination Fee') ? 'bg-violet-50' : 'bg-green-50'}`}>
                  {p.purpose === 'Executive Membership'
                    ? <Crown className="w-4 h-4 text-amber-500" />
                    : <IndianRupee className={`w-4 h-4 ${String(p.purpose || '').startsWith('Nomination Fee') ? 'text-violet-500' : 'text-green-600'}`} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-text-primary">
                      {p.purpose === 'Executive Membership'
                        ? 'Executive Membership'
                        : String(p.purpose || '').startsWith('Nomination Fee')
                          ? 'Nomination Fee'
                          : p.donor_name
                            ? 'Referral Donation'
                            : 'Donation'}
                    </p>
                    {p.donor_name && (
                      <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-full font-medium">
                        by {p.donor_name}{p.ref?.full_name ? ` · ref: ${p.ref.full_name}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary">{formatDate(p.donation_date, lang)} {p.payment_method ? `· ${p.payment_method}` : ''}</p>
                  {(p.purpose || p.transaction_id) && p.purpose !== 'Executive Membership' && (
                    <p className="text-xs text-text-secondary">
                      {[p.purpose, p.transaction_id].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <p className={`text-sm font-semibold shrink-0 ${p.purpose === 'Executive Membership' ? 'text-amber-600' : String(p.purpose || '').startsWith('Nomination Fee') ? 'text-violet-600' : 'text-green-600'}`}>
                  ₹{Number(p.amount).toLocaleString()}
                </p>
              </div>
            ))}
            <div className="flex justify-between pt-2 border-t border-border text-xs text-text-secondary">
              <span>Total</span>
              <span className="font-semibold text-text-primary">₹{memberPayments.reduce((s, p) => s + Number(p.amount), 0).toLocaleString()}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
