import type { Lang, ModuleId, RequestStatus, SupervisorModuleId } from '../types';

export const APP_TEXT = {
  en: {
    brand: 'SVR Engineering',
    appTitle: 'Labour Support',
    supervisorBrand: 'SVR Supervisor',
    supervisorSubtitle: 'Site Operations & Live Sync',
    signInTitle: 'Workforce Support Portal',
    supervisorSignInTitle: 'Site Supervisor Portal',
    signInSubtitle:
      'Check attendance, salary slips, advance and urgent money requests, leave availability, safety PPE, confidential complaints, and your digital ID card.',
    supervisorSignInSubtitle:
      'Punch daily crew attendance and overtime, approve advance, urgent money and leave requests, issue safety PPE OTPs, resolve room tickets, and generate salary slips with live sync to SVR Labour.',
    signInButton: 'Sign in with Google',
    signingIn: 'Signing in...',
    langLabel: 'हिन्दी',
    logout: 'Logout',
    loading: 'Loading your records...',
    home: 'Home',
    profile: 'My Profile',
    attendance: 'Attendance',
    salary: 'My Salary',
    advance: 'Advance',
    urgent_money: 'Urgent Money',
    leave: 'Leave',
    safety: 'Safety PPE',
    complaints: 'Complaints',
    medical: 'Medical Help',
    room: 'Room & Facility',
    site: 'Work & Site',
    notifications: 'Notifications',
    documents: 'ID & Docs',
    help: 'Help & Support',
    more: 'More',
    sup_attendance: 'Roll-Call',
    sup_approvals: 'Approvals',
    sup_safety: 'Safety OTP',
    sup_crew: 'Crew',
    sup_salary: 'Salary Slip',
    sup_admin: 'Admin',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    ready: 'Ready for Pickup',
    confirmed: 'Confirmed',
    resolved: 'Resolved',
    escalated: 'Escalated',
    cancelled: 'Cancelled',
    open: 'Open',
    in_review: 'In Review',
    submitted_to_officer: 'Sent to Officer',
    under_independent_review: 'Under Review',
    quickActions: 'Quick Actions',
    applyAdvance: 'Apply Advance',
    urgentMoneyAction: 'Urgent Money',
    applyLeave: 'Apply Leave',
    safetyRequest: 'Safety Request',
    reportProblem: 'Report Problem',
    attendanceHistory: 'Attendance History',
    todayAttendance: 'Today Attendance',
    dutyTime: 'Duty Time',
    overtime: 'Overtime',
    todayEstimate: "Today's Earning",
    monthTotal: 'This Month Total',
    recentUpdates: 'Important Notifications',
    viewAll: 'View all',
    loadSampleTitle: 'Preview with starter site records',
    loadSampleDesc:
      'Load sample attendance days, salary slips, a ready safety helmet pickup (OTP), and site notices into your private workspace to test every workflow.',
    loadSampleBtn: 'Load Starter Records',
    seeding: 'Loading...',
    sampleLoaded: 'Starter records added to your account.',
    supervisorPunchNotice:
      'Site phones are not permitted during duty. Your attendance is punched by your assigned Supervisor and displayed here read-only.',
    confidentialBanner:
      'Confidential complaints against supervisors hide your name and employee ID from your supervisor and route directly to the Authorized Company Officer.',
    teamLeaveRuleTitle: '10-Member Team Leave Rule',
    teamLeaveRuleDesc:
      'At most 1 worker per 10-member team can have normal leave approved on the same date. Emergency Leave follows a separate urgent approval policy.',
    urgentPolicyBanner:
      'Priority Support: Minimum ₹1,000 · Maximum ₹2,000 · Target resolution within 1 Hour. Delayed requests escalate automatically to Admin.',
    safetyPolicyBanner:
      'Supervisor must issue requested safety gear within 24 hours. Confirm receipt using your 4-digit OTP or report if not received.',
    submit: 'Submit Request',
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    requestSent: 'Request submitted successfully.',
    errorPrefix: 'Could not save:',
    noRecords: 'No records yet.',
  },
  hi: {
    brand: 'SVR Engineering',
    appTitle: 'लेबर सहायता',
    supervisorBrand: 'SVR Supervisor',
    supervisorSubtitle: 'साइट संचालन व लाइव सिंक',
    signInTitle: 'लेबर सपोर्ट पोर्टल',
    supervisorSignInTitle: 'साइट सुपरवाइजर पोर्टल',
    signInSubtitle:
      'अपनी हाजिरी, सैलरी स्लिप, एडवांस व तत्काल सहायता, छुट्टी, सेफ्टी उपकरण, गोपनीय शिकायत और डिजिटल आईडी कार्ड एक जगह देखें।',
    supervisorSignInSubtitle:
      'लेबर की रोज़ की हाजिरी व ओवरटाइम दर्ज करें, एडवांस, तत्काल पैसे, छुट्टी व सेफ्टी OTP जारी करें, रूम समस्या सुलझाएं और सैलरी स्लिप बनाएं — सब कुछ Labour ऐप में लाइव दिखेगा।',
    signInButton: 'Google से लॉगिन करें',
    signingIn: 'लॉगिन हो रहा है...',
    langLabel: 'EN',
    logout: 'लॉगआउट',
    loading: 'आपकी जानकारी लोड हो रही है...',
    home: 'होम',
    profile: 'मेरी जानकारी',
    attendance: 'हाजिरी',
    salary: 'मेरी सैलरी',
    advance: 'एडवांस पैसा',
    urgent_money: 'तत्काल सहायता',
    leave: 'छुट्टी',
    safety: 'सेफ्टी सामान',
    complaints: 'शिकायत',
    medical: 'मेडिकल सहायता',
    room: 'रूम व सुविधा',
    site: 'साइट जानकारी',
    notifications: 'सूचनाएं',
    documents: 'आईडी व दस्तावेज',
    help: 'मदद व सहायता',
    more: 'अन्य',
    sup_attendance: 'हाजिरी पंच',
    sup_approvals: 'स्वीकृतियाँ',
    sup_safety: 'सेफ्टी OTP',
    sup_crew: 'लेबर टीम',
    sup_salary: 'सैलरी स्लिप',
    sup_admin: 'एडमिन',
    pending: 'लंबित',
    approved: 'स्वीकृत',
    rejected: 'अस्वीकृत',
    ready: 'लेने के लिए तैयार',
    confirmed: 'प्राप्त पुष्टि',
    resolved: 'हल हुआ',
    escalated: 'एडमिन को भेजा',
    cancelled: 'रद्द',
    open: 'खुला',
    in_review: 'जांच में',
    submitted_to_officer: 'अधिकारी को भेजा',
    under_independent_review: 'स्वतंत्र जांच में',
    quickActions: 'त्वरित विकल्प',
    applyAdvance: 'एडवांस मांगें',
    urgentMoneyAction: 'तत्काल पैसे',
    applyLeave: 'छुट्टी आवेदन',
    safetyRequest: 'सेफ्टी सामान',
    reportProblem: 'समस्या शिकायत',
    attendanceHistory: 'हाजिरी इतिहास',
    todayAttendance: 'आज की हाजिरी',
    dutyTime: 'ड्यूटी समय',
    overtime: 'ओवरटाइम',
    todayEstimate: 'आज की अनुमानित कमाई',
    monthTotal: 'इस महीने की कुल कमाई',
    recentUpdates: 'जरूरी सूचनाएं',
    viewAll: 'सभी देखें',
    loadSampleTitle: 'सैंपल साइट रिकॉर्ड जोड़ें',
    loadSampleDesc:
      'सभी मॉड्यूल टेस्ट करने के लिए अपनी प्रोफाइल में हाल की हाजिरी, सैलरी स्लिप, OTP वाला सेफ्टी सामान और सूचनाएं जोड़ें।',
    loadSampleBtn: 'सैंपल डेटा लोड करें',
    seeding: 'लोड हो रहा है...',
    sampleLoaded: 'सैंपल रिकॉर्ड आपके खाते में जोड़ दिए गए।',
    supervisorPunchNotice:
      'साइट पर फोन ले जाना मना है। आपकी हाजिरी सुपरवाइजर के फोन से लगाई जाती है और यहां केवल देखने के लिए उपलब्ध है।',
    confidentialBanner:
      'सुपरवाइजर के खिलाफ गोपनीय शिकायत में आपका नाम और आईडी सुपरवाइजर को नहीं दिखेगा। यह सीधे अधिकृत कंपनी अधिकारी को भेजी जाती है।',
    teamLeaveRuleTitle: '10 सदस्य टीम छुट्टी नियम',
    teamLeaveRuleDesc:
      '10 लेबर की टीम में एक दिन पर अधिकतम 1 लेबर की सामान्य छुट्टी मंजूर हो सकती है। इमरजेंसी छुट्टी के लिए अलग स्वीकृति नीति लागू है।',
    urgentPolicyBanner:
      'प्राथमिकता सहायता: न्यूनतम ₹1,000 · अधिकतम ₹2,000 · 1 घंटे में समाधान का लक्ष्य। देरी होने पर एडमिन को स्वतः एस्केलेशन।',
    safetyPolicyBanner:
      'सुपरवाइजर 24 घंटे के अंदर सेफ्टी उपकरण देगा। सामान मिलने पर 4-अंकीय OTP से पुष्टि करें या नहीं मिलने पर रिपोर्ट करें।',
    submit: 'आवेदन भेजें',
    cancel: 'रद्द करें',
    close: 'बंद करें',
    save: 'सेव करें',
    requestSent: 'आपका आवेदन सफलतापूर्वक भेजा गया।',
    errorPrefix: 'सेव नहीं हो सका:',
    noRecords: 'अभी कोई रिकॉर्ड उपलब्ध नहीं है।',
  },
} as const;

export function getStatusLabel(status: RequestStatus | string, lang: Lang): string {
  const dict = APP_TEXT[lang] as Record<string, string>;
  return dict[status] || status.replaceAll('_', ' ');
}

export function getModuleLabel(id: ModuleId | SupervisorModuleId, lang: Lang): string {
  const dict = APP_TEXT[lang] as Record<string, string>;
  return dict[id] || id;
}

export const SAFETY_ITEMS = [
  { key: 'safety_helmet', en: 'Safety Helmet', hi: 'सेफ्टी हेलमेट' },
  { key: 'safety_jacket', en: 'Safety Jacket', hi: 'सेफ्टी जैकेट' },
  { key: 'safety_shoes', en: 'Safety Shoes', hi: 'सेफ्टी जूते' },
  { key: 'safety_goggles', en: 'Safety Goggles', hi: 'सेफ्टी चश्मा' },
  { key: 'safety_gloves', en: 'Safety Gloves', hi: 'सेफ्टी दस्ताने' },
  { key: 'safety_belt', en: 'Safety Belt', hi: 'सेफ्टी बेल्ट' },
  { key: 'ear_protection', en: 'Ear Protection', hi: 'ईयर प्रोटेक्शन' },
  { key: 'dust_mask', en: 'Dust Mask', hi: 'डस्ट मास्क' },
] as const;

export const URGENT_CATEGORIES = [
  { key: 'medical_emergency', en: 'Medical Emergency', hi: 'मेडिकल इमरजेंसी' },
  { key: 'family_emergency', en: 'Family Emergency', hi: 'पारिवारिक इमरजेंसी' },
  { key: 'food_problem', en: 'Food Problem', hi: 'खाने की समस्या' },
  { key: 'room_problem', en: 'Room Problem', hi: 'रूम की समस्या' },
  { key: 'other_emergency', en: 'Other Emergency', hi: 'अन्य इमरजेंसी' },
] as const;

export const GENERAL_COMPLAINT_CATEGORIES = [
  { key: 'room_problem', en: 'Room Problem (1 Hr SLA)', hi: 'रूम की समस्या (1 घंटा लक्ष्य)', sla: 1 },
  { key: 'salary_problem', en: 'Salary Problem', hi: 'सैलरी की समस्या', sla: 24 },
  { key: 'food_problem', en: 'Food Problem', hi: 'खाने की समस्या', sla: 4 },
  { key: 'drinking_water', en: 'Drinking Water', hi: 'पीने का पानी', sla: 2 },
  { key: 'medical_problem', en: 'Medical Problem', hi: 'मेडिकल समस्या', sla: 1 },
  { key: 'safety_problem', en: 'Safety Problem', hi: 'सेफ्टी समस्या', sla: 4 },
  { key: 'other_issue', en: 'Other Issue', hi: 'अन्य समस्या', sla: 24 },
] as const;

export const CONFIDENTIAL_COMPLAINT_CATEGORIES = [
  { key: 'supervisor_misbehaviour', en: 'Supervisor Misbehaviour', hi: 'सुपरवाइजर दुर्व्यवहार' },
  { key: 'threatening', en: 'Threatening', hi: 'धमकी देना' },
  { key: 'harassment', en: 'Harassment', hi: 'उत्पीड़न / परेशानी' },
  { key: 'safety_retaliation', en: 'Safety Retaliation', hi: 'सुरक्षा या बदले की कार्रवाई' },
  { key: 'other_confidential', en: 'Other Confidential Issue', hi: 'अन्य गोपनीय शिकायत' },
] as const;

export const ROOM_CATEGORIES = [
  { key: 'fan_light', en: 'Fan / Light Problem', hi: 'पंखा / लाइट समस्या' },
  { key: 'electricity', en: 'Electricity Problem', hi: 'बिजली समस्या' },
  { key: 'water', en: 'Water Problem', hi: 'पानी समस्या' },
  { key: 'toilet', en: 'Toilet Problem', hi: 'टॉयलेट समस्या' },
  { key: 'cleaning', en: 'Cleaning Request', hi: 'सफाई अनुरोध' },
  { key: 'bed_mattress', en: 'Bed / Mattress Request', hi: 'बेड / गद्दा अनुरोध' },
  { key: 'room_change', en: 'Room Change Request', hi: 'रूम बदलने का अनुरोध' },
] as const;

export const PERMISSION_MATRIX = [
  { taskEn: 'View Profile', taskHi: 'प्रोफाइल देखना', access: 'allowed' as const },
  { taskEn: 'Edit Profile', taskHi: 'प्रोफाइल बदलना', access: 'request_only' as const },
  { taskEn: 'View Attendance', taskHi: 'हाजिरी देखना', access: 'allowed' as const },
  { taskEn: 'Punch Attendance', taskHi: 'हाजिरी पंच करना', access: 'not_allowed' as const },
  { taskEn: 'View Salary', taskHi: 'सैलरी देखना', access: 'allowed' as const },
  { taskEn: 'Edit Salary', taskHi: 'सैलरी बदलना', access: 'not_allowed' as const },
  { taskEn: 'Apply Advance', taskHi: 'एडवांस आवेदन', access: 'allowed' as const },
  { taskEn: 'Apply Urgent Money', taskHi: 'तत्काल सहायता आवेदन', access: 'allowed' as const },
  { taskEn: 'Apply Leave', taskHi: 'छुट्टी आवेदन', access: 'allowed' as const },
  { taskEn: 'Safety Request', taskHi: 'सेफ्टी सामान अनुरोध', access: 'allowed' as const },
  { taskEn: 'Raise Complaint', taskHi: 'शिकायत दर्ज करना', access: 'allowed' as const },
  { taskEn: 'Site Change', taskHi: 'साइट बदलना', access: 'request_only' as const },
];

export const FAQ_ITEMS = [
  {
    qEn: 'Why can I not punch my own attendance?',
    qHi: 'मैं खुद अपनी हाजिरी पंच क्यों नहीं कर सकता?',
    aEn: 'Per SVR Engineering site safety policy, phones are not allowed on duty. Your assigned supervisor punches attendance from their device, and you can inspect it here or submit a Correction Request.',
    aHi: 'कंपनी की सुरक्षा नीति के अनुसार साइट पर फोन ले जाना मना है। सुपरवाइजर आपकी हाजिरी पंच करते हैं और गलती होने पर आप सुधार अनुरोध भेज सकते हैं।',
  },
  {
    qEn: 'Will my supervisor know if I file a confidential complaint?',
    qHi: 'क्या गोपनीय शिकायत करने पर सुपरवाइजर को मेरा नाम दिखेगा?',
    aEn: 'No. Complaints about supervisor misbehaviour, threatening, or harassment hide your name and employee ID from the supervisor and go straight to an Authorized Company Officer.',
    aHi: 'नहीं। सुपरवाइजर दुर्व्यवहार, धमकी या उत्पीड़न की शिकायत सीधे अधिकृत कंपनी अधिकारी को जाती है और आपकी पहचान पूरी तरह गोपनीय रहती है।',
  },
  {
    qEn: 'How does the 10-member team leave rule work?',
    qHi: '10 सदस्य टीम में छुट्टी का नियम कैसे काम करता है?',
    aEn: 'For a 10-worker team, at most 1 normal leave can be approved on the same date so site work stays safe and staffed. Emergency leaves follow a separate urgent approval policy.',
    aHi: '10 लेबर की टीम में एक समय पर अधिकतम 1 लेबर की सामान्य छुट्टी स्वीकृत होती है। आपातकालीन छुट्टी के लिए अलग स्वीकृति नियम है।',
  },
  {
    qEn: 'What are the Urgent Money request limits?',
    qHi: 'तत्काल सहायता (Urgent Money) की सीमा क्या है?',
    aEn: 'You can request between ₹1,000 and ₹2,000 with an emergency reason. Target processing is within 1 hour, after which it automatically escalates to Admin.',
    aHi: 'आप इमरजेंसी कारण बताकर ₹1,000 से ₹2,000 तक मांग सकते हैं। समाधान का लक्ष्य 1 घंटा है और देरी होने पर यह स्वतः एडमिन के पास एस्केलेट हो जाता है।',
  },
];
