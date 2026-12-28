# Akhil Bharatiya Goswami Sabha — Paschim Bangal

Official community website for Akhil Bharatiya Goswami Sabha, Paschim Bangal. A full-featured community platform built with React 19, Vite, TypeScript, Tailwind CSS v4, and Supabase.

**Live:** [akhilbharatiyagoswami.com](https://akhilbharatiyagoswami.com)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS v4 |
| Backend / Database | Supabase (PostgreSQL + Auth + Storage + RLS) |
| Routing | React Router v7 |
| i18n | i18next (English + Hindi) |
| PDF | jsPDF + html2canvas (receipts, certificates, member profile) |
| Excel | XLSX + ExcelJS (reports, bulk upload) |
| QR Code | qrcode.react |
| Icons | Lucide React |
| Notifications | react-hot-toast |
| Analytics | Vercel Analytics + Speed Insights |
| Error tracking | Sentry |

---

## Project Structure

```
src/
├── App.tsx                          # Route definitions
├── main.tsx                         # Entry point + PWA back-button fix
│
├── admin/                           # Admin panel (super_admin / admin / viewer)
│   ├── Dashboard.tsx                # Stats, charts, quick actions, pending approvals
│   ├── designations/
│   │   └── Designations.tsx
│   ├── directory/
│   │   ├── AddBusiness.tsx / EditBusiness.tsx / ManageDirectory.tsx
│   ├── forms/
│   │   └── FormSubmissions.tsx
│   ├── gallery/
│   │   └── ManageGallery.tsx
│   ├── logs/
│   │   └── AdminLogs.tsx
│   ├── matrimonial/
│   │   ├── AddMatrimonial.tsx / EditMatrimonial.tsx / ManageMatrimonial.tsx
│   ├── media/
│   │   ├── Articles.tsx             # Write & publish articles
│   │   ├── BulkIDCards.tsx          # 3 card designs, JSZip bulk download
│   │   ├── Certificates.tsx         # 4 templates, signatories, PDF via html2canvas
│   │   └── LiveDarshan.tsx          # 12 YouTube slot manager
│   ├── members/
│   │   ├── AllMembers.tsx / AddMember.tsx / MemberDetail.tsx
│   │   ├── PendingApprovals.tsx / OutsiderDonors.tsx
│   │   ├── PaymentHistory.tsx       # Membership, donation, nomination, souvenir tabs
│   │   ├── AddPayment.tsx / ExpenseHistory.tsx / AddExpense.tsx
│   │   ├── Bank.tsx                 # Internal transactions (charges, interest, balance)
│   │   └── BulkPayment.tsx
│   ├── nominations/
│   │   └── Nominations.tsx          # Elections: auto status from dates, voter viewer
│   ├── promo-popups/
│   │   └── PromoPopups.tsx
│   ├── reports/
│   │   └── Reports.tsx              # Financial report with nomination category
│   ├── souvenir/
│   │   └── Souvenir.tsx
│   ├── sub-admins/
│   │   ├── SubAdmins.tsx            # Edit permissions inline modal
│   │   └── AddSubAdmin.tsx
│   ├── subscribers/
│   │   └── Subscribers.tsx
│   └── yearly-planner/
│       ├── YearlyPlanner.tsx / AddEvent.tsx / EditEvent.tsx
│
├── auth/
│   ├── Login.tsx / Register.tsx / ForgotPassword.tsx / ResetPassword.tsx
│   ├── ApprovalGuard.tsx / AuthGuard.tsx / RoleGuard.tsx
│
├── components/
│   ├── layout/
│   │   ├── AdminLayout.tsx          # Sidebar with route-based permission filter
│   │   ├── ProfileLayout.tsx
│   │   └── PublicLayout.tsx
│   ├── shared/
│   │   ├── AudioPlayer.tsx          # Floating glass audio player
│   │   ├── CertificateHtmlPreview.tsx  # Shared HTML certificate renderer
│   │   ├── CookieBanner.tsx
│   │   ├── Footer.tsx
│   │   ├── Navbar.tsx
│   │   ├── PromoPopup.tsx           # Body-scroll-locked modal
│   │   └── ScrollToTop.tsx          # history.scrollRestoration = manual
│   ├── ui/
│   │   ├── Spinner.tsx / DateInput.tsx / DateMaskInput.tsx
│   │   ├── MemberSelect.tsx / TimeMaskInput.tsx
│   └── SEO.tsx
│
├── hooks/
│   ├── useAuth.ts                   # Auth state, roles, hasPermission, canWrite
│   └── useDesignations.ts
│
├── lib/
│   ├── supabase.ts
│   ├── receiptPdf.ts                # Donation / Membership / Nomination receipt PDF
│   ├── certificatePdf.ts            # Legacy jsPDF certificate (Classic/Modern/Tricolor)
│   ├── generateCertificateHtml.tsx  # html2canvas-based certificate PDF (supports Hindi)
│   ├── adminLog.ts
│   ├── transliterate.ts             # EN→HI phonetic transliteration (max 6-char match)
│   └── utils.ts
│
├── pages/                           # 23 public-facing pages
│   ├── Homepage.tsx                 # Hero, stats, articles slider, live darshan thumbnails
│   ├── About.tsx / Events.tsx / EventDetail.tsx
│   ├── Members.tsx / BusinessDirectory.tsx
│   ├── Matrimonial.tsx / MatrimonialDetail.tsx
│   ├── Gallery.tsx / GalleryAlbum.tsx
│   ├── Articles.tsx / ArticleDetail.tsx  # Public article listing + slug-based detail
│   ├── LiveDarshan.tsx              # 12 YouTube live streams
│   ├── NominationsPage.tsx          # Voting page (login + executive only)
│   ├── Souvenirs.tsx / Donate.tsx / Contact.tsx
│   ├── VerifyMember.tsx / PendingApproval.tsx / Unsubscribe.tsx
│   ├── NotFound.tsx
│   ├── PrivacyPolicy.tsx / TermsOfService.tsx / CookiePolicy.tsx
│
├── profile/                         # Member profile section (auth-gated)
│   ├── MyProfile.tsx / EditProfile.tsx / FamilyMembers.tsx
│   ├── MyDonations.tsx              # Donation / Membership / Nomination / Referral tabs
│   ├── Membership.tsx / BusinessDetails.tsx / MyMatrimonial.tsx
│   ├── MyCertificates.tsx           # Issued certificates with correct template preview
│   └── MyNominations.tsx            # Apply for nominations, track status
│
└── types/
    └── index.ts                     # ADMIN_PERMISSIONS, all TypeScript interfaces
```

---

## Features

### Public Website
- **Homepage** — hero video, member stats, latest articles slider, live darshan thumbnails, governing body
- **Articles** — admin-published articles with cover images, slug-based URLs, author photos
- **Live Darshan** — 12 YouTube live stream slots (thumbnail on homepage, iframes on /live-darshan)
- **Events** — listings with detail pages and dynamic SEO
- **Members Directory** — paginated with verification
- **Business Directory** — searchable listings
- **Matrimonial** — executive-only, card-based profiles
- **Gallery** — albums with photos
- **Souvenirs** — downloadable event magazines
- **Bilingual** — English + Hindi via i18next

### Member Profile
- Edit profile, photo upload, family members
- **My Donations** — 4 tabs: Donations / Membership / Nomination Fees / Referral Payments
- Membership history with executive status
- Business details with logo and visiting card
- **My Certificates** — issued certificates shown with correct template (Classic/Modern/Royal/Tricolor)
- **My Nominations** — apply for elections, track approval, view voting status

### Nominations & Voting (New)
- Admin creates elections with designation, fee, nomination deadline, voting deadline
- Status derived **automatically from dates** — no manual open/close needed
- Executive members apply via their profile; admin approves with payment method selection
- Nomination fee auto-recorded in donations on approval
- **Voting page** (`/nominations`) — executive-only, one vote per member per election
- Votes hidden from members while voting open; results with % bar after close
- Admin sees live vote counts and can click count to see voter names

### Certificates
- 4 templates: Classic (landscape), Modern (landscape), Royal/Samman Patra (portrait), Tricolor (portrait)
- Signatories: up to 4 slots with designation picker, auto-fetches member name, signature image upload
- PDF generation via html2canvas — **supports Hindi/Devanagari text**
- Shared HTML preview component used in both admin picker and member profile

### Admin Panel
- **3-tier roles**: `super_admin` / `admin` (route-based permissions) / `viewer` (full read-only)
- **14 permission types**: Members, Payments, Events, Gallery, Matrimonial, Business Directory, Reports, Community, Articles, Live Darshan, Certificates, Bulk ID Cards, Designations, Nominations
- **Members**: list, add, approve, edit, block/unblock, export Excel
- **Payments**: donation / membership / nomination / souvenir; delete confirmation modal
- **Financial Reports**: year-wise charts, nomination category, Nomination Fees tile and Excel sheet
- **Dashboard**: 12 stat tiles + year-wise member growth chart + amount received chart
- **Articles**: write, publish, cover image upload with compression, slug-based URLs
- **Bulk ID Cards**: 3 designs (PVC, Event Badge, Centered Portrait), JSZip download
- **Nominations**: elections management, candidate approval, voter viewer popup

### PDF Generation
- Donation / Membership / Nomination Fee receipts (A5, branded, correct type label)
- Certificate PDF via html2canvas (supports Hindi, all 4 templates, with signatories)
- Member profile PDF

### PWA Support
- Installable as home-screen app (Chrome)
- Back-button fix: `history.replaceState` prevents app closing on back press
- `history.scrollRestoration = 'manual'` prevents scroll-jump on page load

---

## All Pages

### Public Pages
| Route | Description |
|-------|-----------|
| `/` | Homepage |
| `/about` | About Us |
| `/events` | Events listing |
| `/events/:id` | Event detail (dynamic SEO) |
| `/members` | Members directory |
| `/businesses` | Business directory |
| `/matrimonial` | Matrimonial profiles |
| `/matrimonial/:id` | Profile detail |
| `/gallery` | Gallery albums |
| `/gallery/:id` | Album photos |
| `/articles` | Articles listing |
| `/articles/:slug` | Article detail |
| `/live-darshan` | 12 live YouTube streams |
| `/souvenirs` | Downloadable magazines |
| `/donate` | UPI QR + bank details |
| `/contact` | Contact form |
| `/verify` | Verify member ID |
| `/privacy-policy` / `/terms-of-service` / `/cookie-policy` | Legal pages |

### Auth-Required Pages
| Route | Description |
|-------|-----------|
| `/nominations` | Voting page (executive members only) |
| `/profile/*` | Member profile section |

### Admin Panel Pages
| Route | Description |
|-------|-----------|
| `/admin` | Dashboard |
| `/admin/nominations` | Elections management |
| `/admin/members` | Members + approvals + outsider donors |
| `/admin/payments` | Payment history with 5 types |
| `/admin/bank` | Internal transactions |
| `/admin/expenses` | Expense tracking |
| `/admin/reports` | Financial reports + Excel export |
| `/admin/gallery` | Gallery management |
| `/admin/certificates` | Certificate types + issue |
| `/admin/articles` | Article management |
| `/admin/live-darshan` | Live stream slot management |
| `/admin/id-cards` | Bulk ID card download |
| `/admin/souvenir` | Souvenir + sponsors |
| `/admin/yearly-planner` | Events planner |
| `/admin/matrimonial` | Matrimonial management |
| `/admin/business` | Business directory |
| `/admin/sub-admins` | Role & permission management |
| `/admin/designations` | Designation management |
| `/admin/promo-popups` | Promo popups |
| `/admin/forms` | Form submissions |
| `/admin/subscribers` | Email subscribers |
| `/admin/logs` | Activity logs |

---

## Stats

- **110+ source files** (`.tsx` / `.ts`)
- **~28,000 lines of code**
- **23 public pages** + **22 admin pages** + **9 profile pages** + **7 auth pages**
- **100/100 SEO** · **94/100 Desktop Performance** · **96/100 Best Practices** *(Google PageSpeed)*

---

## License

**Copyright © 2024–2026 Akhil Bharatiya Goswami Sabha, Paschim Bangal. All rights reserved.**

This software and its source code are the exclusive property of Akhil Bharatiya Goswami Sabha, Paschim Bangal. No part of this codebase may be copied, reproduced, distributed, modified, reverse-engineered, or used — in whole or in part — for any purpose without the express written permission of the owner.

Unauthorized use, reproduction, or distribution of this code is strictly prohibited and may result in legal action.
