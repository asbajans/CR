export type BlogPostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  tags: string[];
  publishedAt: string | null;
};

export type BlogPost = BlogPostSummary & {
  content: string;
  status: 'DRAFT' | 'PUBLISHED';
  metaTitle: string | null;
  metaDescription: string | null;
  aiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
  related?: BlogPostSummary[];
};

export type Reference = {
  id: string;
  name: string | null;
  title: string | null;
  company: string | null;
  quote: string | null;
  url: string | null;
  imageUrl: string | null;
  rating: number;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Testimonial = {
  id: string;
  name: string;
  title: string | null;
  clinic: string | null;
  content: string;
  rating: number;
  avatarUrl: string | null;
  reviewedAt: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BlogTopicStatus = 'QUEUED' | 'SCHEDULED' | 'GENERATING' | 'PUBLISHED' | 'FAILED';

export type BlogTopic = {
  id: string;
  topic: string;
  keywords: string;
  status: BlogTopicStatus;
  postId: string | null;
  post: { id: string; slug: string; status: 'DRAFT' | 'PUBLISHED' } | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BlogAutomation = {
  id: number;
  enabled: boolean;
  intervalDays: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AiStatus = {
  configured: boolean;
  provider: string;
  model: string;
  fallbackModel: string;
};

export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type ApiListResponse<T> = {
  success: boolean;
  data: T[];
  pagination?: Pagination;
};

export type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type AiGenerateResult = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
};

export type DemoAccessLead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  clinicName: string | null;
  roleUsed: string;
  demoEmail: string | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
};

export type AiGenerateInput = {
  type: 'BLOG' | 'SOCIAL' | 'GENERAL';
  topic: string;
  keywords?: string;
  tone?: string;
  audience?: string;
  length?: 'SHORT' | 'MEDIUM' | 'LONG';
};

export type LicenseEntitlements = {
  whatsappQr: boolean;
  messagingApi: boolean;
  metaMessaging: boolean;
  metaLeadAdsCapi: boolean;
  aiAdsManager: boolean;
  aiAutoReply: boolean;
  aiTranscript: boolean;
  aiAnalysis: boolean;
  pbxIntegration: boolean;
  voiceAiAgent: boolean;
  mobileApp: boolean;
};

export type LicenseQuotas = {
  aiTokensLimit: number | null;
  aiRepliesLimit: number | null;
  transcriptMinutesLimit: number | null;
  callMinutesLimit: number | null;
  whatsappSessionsLimit: number | null;
  metaMessagesLimit: number | null;
  metaCapiEventsLimit: number | null;
};

export type ClientMetaConnectionSummary = {
  status: string;
  pageId: string | null;
  pageName: string | null;
  igAccountId: string | null;
  igUsername: string | null;
  wabaId: string | null;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  adAccountId: string | null;
  adAccountName: string | null;
  pixelId: string | null;
  pixelName?: string | null;
  scopes: string[];
  tokenExpiresAt?: string | null;
  lastWebhookAt: string | null;
  lastError: string | null;
};

export type ClientLicense = {
  id: string;
  clientKey: string;
  clinicCode?: string | null;
  mobileApiUrl?: string | null;
  productCode: string;
  clientName: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  instanceUrl?: string | null;
  lastInstanceUrl?: string | null;
  planCode: string;
  planName: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
  entitlements: LicenseEntitlements;
  quotas: LicenseQuotas;
  metaConnection?: ClientMetaConnectionSummary | null;
  waSessions?: Array<{
    id: string;
    slotKey: string;
    instanceName: string;
    label: string | null;
    phoneNumber: string | null;
    sessionStatus: string;
    lastConnectedAt: string | null;
  }>;
  validUntil?: string | null;
  lastHeartbeatAt?: string | null;
  notes?: string | null;
  monthlyUsage: Record<string, number>;
  createdAt: string;
  updatedAt: string;
};

export type ClientLicenseUsageEvent = {
  id: string;
  metric: string;
  quantity: string | number;
  unit: string;
  referenceType?: string | null;
  referenceId?: string | null;
  recordedAt: string;
};
