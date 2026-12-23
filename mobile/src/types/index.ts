export type UserRole = 'ADMIN' | 'DENTIST' | 'CALL_CENTER' | 'SALES' | 'BANKO';

export type ClinicEntitlements = {
  whatsappQr?: boolean;
  messagingApi?: boolean;
  metaMessaging?: boolean;
  metaLeadAdsCapi?: boolean;
  aiAdsManager?: boolean;
  aiAutoReply?: boolean;
  aiTranscript?: boolean;
  aiAnalysis?: boolean;
  pbxIntegration?: boolean;
  voiceAiAgent?: boolean;
  mobileApp?: boolean;
};

export type ResolvedClinic = {
  clinicCode: string;
  clinicName: string;
  apiBaseUrl: string;
  status: string;
  planName?: string | null;
  entitlements: ClinicEntitlements;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  demoMode?: boolean;
  demoRestricted?: boolean;
};

export type NotificationItem = {
  id: string;
  type:
    | 'INBOUND_MESSAGE'
    | 'AI_HANDOFF'
    | 'NEW_LEAD'
    | 'INCOMING_CALL'
    | 'MISSED_CALL'
    | 'PATIENT_ARRIVED'
    | 'PLAN_APPROVED'
    | 'PAYMENT_RECEIVED'
    | 'CASH_HANDOVER'
    | 'APPOINTMENT_REMINDER'
    | string;
  title: string;
  body: string;
  data?: Record<string, any> | null;
  readAt?: string | null;
  createdAt: string;
};

export type NeedsYouItem = {
  id: string;
  kind:
    | 'UNREAD_MESSAGE'
    | 'AI_HANDOFF'
    | 'MISSED_CALL'
    | 'NEW_LEAD'
    | 'CALLBACK_DUE'
    | 'WAITING_VISIT'
    | 'PENDING_HANDOVER';
  title: string;
  subtitle: string;
  preview: string;
  channel?: string | null;
  createdAt: string;
  target: {
    screen: 'chat' | 'call' | 'lead' | 'patient' | 'today' | 'payments';
    id: string;
  };
};

export type ActiveSession = {
  visitId: string;
  protokolNo: string;
  patientId: string | null;
  patientName: string;
  hastaNo: string | null;
  title: string;
  staffName: string | null;
  startedAt: string;
  duration: number;
};

export type MobileTodayAppointment = {
  id: string;
  randevuNo: string;
  type: 'MEETING' | 'EXAMINATION' | 'TREATMENT';
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  appointmentDate: string;
  duration?: number | null;
  title?: string | null;
  procedureType?: string | null;
  notes?: string | null;
  patientId?: string | null;
  leadId?: string | null;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  lead?: { id: string; name: string; phone: string; source: string; status: string } | null;
  user?: { id: string; name: string; role: UserRole } | null;
  visit?: { id: string; protokolNo: string; status: string; visitDate: string } | null;
};

export type MobileWalkInVisit = {
  id: string;
  protokolNo: string;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  visitDate: string;
  channel?: string | null;
  notes?: string | null;
  patientId?: string | null;
  leadId?: string | null;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  lead?: { id: string; name: string; phone: string; source: string } | null;
};

export type MobileTodayResponse = {
  date: string;
  activeSession: ActiveSession | null;
  needsYou: NeedsYouItem[];
  schedule: {
    appointments: MobileTodayAppointment[];
    walkInVisits: MobileWalkInVisit[];
  };
  visitsSummary: {
    today: number;
    waiting: number;
    inProgress: number;
    completed: number;
  };
  badges: {
    unreadMessages: number;
    unreadNotifications: number;
    missedCalls: number;
    waitingVisits: number;
    pendingHandovers: number;
  };
  modules: {
    messagingEnabled: boolean;
    pbxConfigured: boolean;
    sipConfigured: boolean;
    clinicCode: string | null;
  };
};

export type SipConfigResponse = {
  configured: boolean;
  sipExtension: string | null;
  sipUsername: string | null;
  sipPassword: string | null;
  sipDomain: string | null;
  wssUrl: string | null;
  displayName: string | null;
  iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>;
  fallbackClickToCall: boolean;
};

export type StaffMember = {
  id: string;
  name: string;
  role: UserRole;
};

export type PatientSummary = {
  id: string;
  hastaNo: string;
  name: string;
  surname: string;
  tc?: string | null;
  phone: string;
  email?: string | null;
  balance?: string | number | null;
};

export type LeadSubmissionItem = {
  id: string;
  leadId: string;
  patientId?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  source: string;
  campaign?: { id: string; name: string } | null;
  form?: { id: string; name: string } | null;
  description?: string | null;
  submittedAt: string;
};

export type LeadSummary = {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  source: string;
  status: string;
  patientId?: string | null;
  callbackAt?: string | null;
  callbackNote?: string | null;
  description?: string | null;
  createdAt?: string;
  _count?: { notes?: number; submissions?: number };
};

export type VisitRecord = {
  id: string;
  protokolNo: string;
  appointmentId?: string | null;
  patientId?: string | null;
  leadId?: string | null;
  channel?: string | null;
  campaignId?: string | null;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  visitDate: string;
  notes?: string | null;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  lead?: { id: string; name: string; phone: string; source: string } | null;
  campaign?: { id: string; name: string; channel: string } | null;
  appointment?: {
    id: string;
    randevuNo: string;
    type: 'MEETING' | 'EXAMINATION' | 'TREATMENT';
    appointmentDate: string;
    procedureType?: string | null;
    title?: string | null;
    duration?: number | null;
    user?: { id: string; name: string; role: UserRole } | null;
  } | null;
};

export type MessagingChannelType = 'WHATSAPP' | 'MESSENGER' | 'INSTAGRAM' | 'SMS' | 'EMAIL' | 'WEBCHAT';

export type ConversationItem = {
  id: string;
  status: 'OPEN' | 'PENDING' | 'CLOSED';
  unreadCount: number;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  externalThreadId?: string;
  aiAutoReply?: boolean | null;
  aiPausedUntil?: string | null;
  needsHumanAttention?: boolean;
  aiHandoffReason?: string | null;
  aiSummary?: string | null;
  aiSentiment?: string | null;
  aiIntent?: string | null;
  aiScore?: number | null;
  createdAt: string;
  updatedAt?: string;
  channel: {
    id: string;
    type: MessagingChannelType;
    name: string;
    phoneNumber?: string | null;
    isActive: boolean;
  };
  contact: {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    notes?: string | null;
  };
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  lead?: { id: string; name: string; phone: string; source: string; status: string } | null;
  assignedTo?: { id: string; name: string; role: UserRole } | null;
};

export type MessageItem = {
  id: string;
  conversationId: string;
  direction: 'INBOUND' | 'OUTBOUND';
  channelType: MessagingChannelType;
  kind: string;
  body?: string | null;
  mediaUrl?: string | null;
  status: 'RECEIVED' | 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  error?: string | null;
  sentByAi?: boolean;
  sentAt: string;
};

export type ConversationContext = {
  conversation: ConversationItem;
  contact: ConversationItem['contact'];
  lead?: LeadSummary | null;
  patient?: PatientSummary | null;
};

export type CallLogItem = {
  id: string;
  provider: string;
  direction: 'INBOUND' | 'OUTBOUND';
  status: 'RINGING' | 'IN_PROGRESS' | 'COMPLETED' | 'MISSED' | 'FAILED' | 'VOICEMAIL';
  fromNumber: string;
  toNumber?: string | null;
  extension?: string | null;
  startedAt: string;
  answeredAt?: string | null;
  endedAt?: string | null;
  durationSec: number;
  recordingUrl?: string | null;
  transcriptText?: string | null;
  transcriptStatus?: string;
  aiSummary?: string | null;
  aiSentiment?: string | null;
  aiIntent?: string | null;
  aiScore?: number | null;
  aiSuggestedAction?: string | null;
  notes?: string | null;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  lead?: { id: string; name: string; phone: string; status: string; source?: string } | null;
  handledBy?: { id: string; name: string; role: UserRole } | null;
};

export type TelephonyStatus = {
  asteriskAmi: { configured: boolean; connected: boolean; host?: string | null; wsServerUrl?: string | null };
  aiConfigured: boolean;
  whisperConfigured: boolean;
  stats: { totalCalls: number; transcribedCalls: number; analyzedCalls: number };
};

export type ToothCondition =
  | 'healthy'
  | 'caries'
  | 'filled'
  | 'root_canal'
  | 'crown'
  | 'implant'
  | 'missing'
  | 'extraction'
  | 'fracture';

export type ToothFinding = {
  id?: string;
  toothNo: string;
  condition: ToothCondition | string;
  surfaces?: string | null;
  notes?: string | null;
};

export type MedicalRecord = {
  id?: string;
  allergies?: string | null;
  chronicDiseases?: string | null;
  medications?: string | null;
  notes?: string | null;
};

export type DiagnosisItem = {
  id: string;
  toothNo?: string | null;
  code?: string | null;
  title: string;
  description?: string | null;
  status: 'ACTIVE' | 'RESOLVED';
  diagnosedAt: string;
  doctor?: { id: string; name: string } | null;
};

export type TreatmentRecordItem = {
  id: string;
  toothNo?: string | null;
  procedureName: string;
  quantity: number;
  unitPrice: string | number;
  total: string | number;
  status: 'PLANNED' | 'APPLIED' | 'CANCELLED';
  appliedAt: string;
  notes?: string | null;
  doctor?: { id: string; name: string } | null;
};

export type PrescriptionItem = {
  id: string;
  prescriptionNo?: string | null;
  issuedAt: string;
  items: Array<{ name: string; dosage?: string; frequency?: string; duration?: string }>;
  notes?: string | null;
  doctor?: { id: string; name: string } | null;
};

export type ClinicalNoteItem = {
  id: string;
  type: 'NOTE' | 'ANAMNESIS' | 'FOLLOW_UP';
  content: string;
  createdAt: string;
  doctor?: { id: string; name: string } | null;
};

export type CatalogService = {
  id: string;
  category: string;
  name: string;
  code?: string | null;
  price: string | number;
  vatRate?: string | number;
};

export type TreatmentPlanItem = {
  id?: string;
  toothNo?: string | null;
  serviceId?: string | null;
  tariffItemId?: string | null;
  code?: string | null;
  treatment: string;
  price: string | number;
  quantity: number;
  vatRate?: string | number;
  discount?: string | number;
  total?: string | number;
  stepOrder: number;
  isCompleted?: boolean;
  completedAt?: string | null;
  completedBy?: { id: string; name: string; role?: UserRole } | null;
};

export type TreatmentPlanDetail = {
  id: string;
  patientId: string;
  doctorId?: string | null;
  status: 'DRAFT' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED';
  totalPrice: string | number;
  discount: string | number;
  subtotal?: string | number | null;
  vatAmount?: string | number;
  grandTotal?: string | number | null;
  currency?: string;
  notes?: string | null;
  paymentPlan?: { note?: string } | null;
  approvedAt?: string | null;
  createdAt: string;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  doctor?: { id: string; name: string } | null;
  items: TreatmentPlanItem[];
  invoices?: Array<{ id: string; amount: string | number; paidAmount: string | number; status: string }>;
};

export type PatientDetail = {
  id: string;
  hastaNo: string;
  name: string;
  surname: string;
  tc: string;
  phone: string;
  email?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  bloodGroup?: string | null;
  address?: string | null;
  balance?: string | number;
  notes?: string | null;
  dentist?: { id: string; name: string } | null;
  medicalRecord?: MedicalRecord | null;
  toothFindings?: ToothFinding[];
  diagnoses?: DiagnosisItem[];
  treatmentRecords?: TreatmentRecordItem[];
  prescriptions?: PrescriptionItem[];
  clinicalNotes?: ClinicalNoteItem[];
  appointments?: MobileTodayAppointment[];
  visits?: VisitRecord[];
  treatmentPlans?: TreatmentPlanDetail[];
  leads?: Array<{
    id: string;
    source: string;
    status: string;
    createdAt: string;
    campaign?: { id: string; name: string } | null;
  }>;
  submissions?: LeadSubmissionItem[];
};

export type LeadNoteItem = {
  id: string;
  content: string;
  createdAt: string;
  createdBy?: { id: string; name: string; role: UserRole } | null;
};

export type LeadDetail = LeadSummary & {
  notes?: LeadNoteItem[];
  submissions?: LeadSubmissionItem[];
  patient?: { id: string; hastaNo: string; name: string; surname: string } | null;
  appointments?: Array<{ id: string; randevuNo: string; type: string; status: string; appointmentDate: string }>;
  visits?: Array<{ id: string; protokolNo: string; status: string; visitDate: string }>;
};

export type PaymentMethodItem = {
  id: string;
  name: string;
  isActive: boolean;
};

export type InvoiceRecord = {
  id: string;
  planId: string;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  amount: string | number;
  paidAmount: string | number;
  currency?: string;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE';
  dueDate?: string | null;
  paidAt?: string | null;
  createdAt: string;
  plan?: {
    id: string;
    patientId: string;
    patient?: { id: string; hastaNo: string; name: string; surname: string } | null;
  } | null;
};

export type CollectionRecord = {
  id: string;
  invoiceId?: string | null;
  patientId?: string | null;
  amount: string | number;
  notes?: string | null;
  createdAt: string;
  method?: { id: string; name: string } | null;
  collectedBy?: { id: string; name: string; role: UserRole } | null;
  patient?: { id: string; hastaNo: string; name: string; surname: string; phone: string } | null;
  invoice?: { id: string; amount: string | number; paidAmount: string | number; status: string } | null;
};

export type CashRegisterInfo = {
  register: { id: string; userId: string; balance: string | number };
  todayTotal: number;
};

export type CashRegisterSummary = {
  userId: string;
  name: string;
  role: UserRole;
  balance: number;
};

export type CashHandoverRecord = {
  id: string;
  fromUserId: string;
  toUserId: string;
  amount: string | number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string | null;
  createdAt: string;
  fromUser?: { id: string; name: string; role: UserRole } | null;
  toUser?: { id: string; name: string; role: UserRole } | null;
};
