import axios from 'axios';
import type {
  AdminUser,
  AiGenerateInput,
  AiGenerateResult,
  AiStatus,
  ApiListResponse,
  ApiResponse,
  BlogAutomation,
  BlogPost,
  BlogPostSummary,
  BlogTopic,
  ClientLicense,
  ClientLicenseUsageEvent,
  LicenseEntitlements,
  LicenseQuotas,
  Reference,
  Testimonial,
} from '../types';

const TOKEN_KEY = 'okliva_website_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function apiErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message || error.message;
  }
  return error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu';
}

export const authApi = {
  login: async (email: string, password: string) => {
    const response = await api.post<ApiResponse<{ user: AdminUser; token: string }>>('/auth/login', {
      email,
      password,
      scope: 'panel',
    });
    return response.data.data;
  },
  me: async () => {
    const response = await api.get<ApiResponse<AdminUser>>('/content/session');
    return response.data.data;
  },
};

export const publicApi = {
  blog: async (params: { page?: number; pageSize?: number; q?: string; tag?: string } = {}) => {
    const response = await api.get<ApiListResponse<BlogPostSummary>>('/public/blog', { params });
    return response.data;
  },
  blogPost: async (slug: string) => {
    const response = await api.get<ApiResponse<BlogPost>>(`/public/blog/${encodeURIComponent(slug)}`);
    return response.data.data;
  },
  references: async () => {
    const response = await api.get<ApiListResponse<Reference>>('/public/references');
    return response.data.data;
  },
  testimonials: async () => {
    const response = await api.get<ApiListResponse<Testimonial>>('/public/testimonials');
    return response.data.data;
  },
};

export type TestimonialPayload = {
  name?: string;
  title?: string | null;
  clinic?: string | null;
  content?: string;
  rating?: number;
  avatarUrl?: string | null;
  reviewedAt?: string;
  isPublished?: boolean;
};

export type BlogAutomationPayload = {
  enabled?: boolean;
  intervalDays?: number;
};

export type BlogPayload = {
  title?: string;
  slug?: string;
  excerpt?: string | null;
  content?: string;
  coverImageUrl?: string | null;
  status?: 'DRAFT' | 'PUBLISHED';
  authorName?: string | null;
  tags?: string[] | string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  aiGenerated?: boolean;
};

export const contentApi = {
  blogList: async (params: { page?: number; pageSize?: number; q?: string; status?: string } = {}) => {
    const response = await api.get<ApiListResponse<BlogPost>>('/content/blog', { params });
    return response.data;
  },
  blogGet: async (id: string) => {
    const response = await api.get<ApiResponse<BlogPost>>(`/content/blog/${id}`);
    return response.data.data;
  },
  blogCreate: async (payload: BlogPayload & { title: string; content: string }) => {
    const response = await api.post<ApiResponse<BlogPost>>('/content/blog', payload);
    return response.data.data;
  },
  blogUpdate: async (id: string, payload: BlogPayload) => {
    const response = await api.put<ApiResponse<BlogPost>>(`/content/blog/${id}`, payload);
    return response.data.data;
  },
  blogBulkCreate: async (posts: (BlogPayload & { title: string; content: string })[]) => {
    const response = await api.post<ApiResponse<BlogPost[]>>('/content/blog/bulk', { posts });
    return response.data.data;
  },
  blogDelete: async (id: string) => {
    await api.delete(`/content/blog/${id}`);
  },
  references: async () => {
    const response = await api.get<ApiListResponse<Reference>>('/content/references');
    return response.data.data;
  },
  referenceCreate: async (payload: Partial<Reference> & { imageUrl: string; url: string }) => {
    const response = await api.post<ApiResponse<Reference>>('/content/references', payload);
    return response.data.data;
  },
  referenceUpdate: async (id: string, payload: Partial<Reference>) => {
    const response = await api.put<ApiResponse<Reference>>(`/content/references/${id}`, payload);
    return response.data.data;
  },
  referenceDelete: async (id: string) => {
    await api.delete(`/content/references/${id}`);
  },
  testimonials: async () => {
    const response = await api.get<ApiListResponse<Testimonial>>('/content/testimonials');
    return response.data.data;
  },
  testimonialCreate: async (payload: TestimonialPayload & { name: string; content: string }) => {
    const response = await api.post<ApiResponse<Testimonial>>('/content/testimonials', payload);
    return response.data.data;
  },
  testimonialUpdate: async (id: string, payload: TestimonialPayload) => {
    const response = await api.put<ApiResponse<Testimonial>>(`/content/testimonials/${id}`, payload);
    return response.data.data;
  },
  testimonialDelete: async (id: string) => {
    await api.delete(`/content/testimonials/${id}`);
  },
  blogAutomation: async () => {
    const response = await api.get<ApiResponse<BlogAutomation>>('/content/blog/automation');
    return response.data.data;
  },
  blogAutomationUpdate: async (payload: BlogAutomationPayload) => {
    const response = await api.put<ApiResponse<BlogAutomation>>('/content/blog/automation', payload);
    return response.data.data;
  },
  blogTopics: async () => {
    const response = await api.get<ApiListResponse<BlogTopic>>('/content/blog/topics');
    return response.data.data;
  },
  blogTopicAdd: async (topics: string[]) => {
    const response = await api.post<ApiResponse<{ added: number }>>('/content/blog/topics', {
      topics: topics.map((topic) => ({ topic })),
    });
    return response.data.data;
  },
  blogTopicDelete: async (id: string) => {
    await api.delete(`/content/blog/topics/${id}`);
  },
  blogTopicGenerate: async (id: string) => {
    const response = await api.post<ApiResponse<{ status: string }>>(`/content/blog/topics/${id}/generate`);
    return response.data.data;
  },
  blogTick: async () => {
    const response = await api.post<ApiResponse<{ status: string }>>('/content/blog/tick');
    return response.data.data;
  },
  aiStatus: async () => {
    const response = await api.get<ApiResponse<AiStatus>>('/content/ai/status');
    return response.data.data;
  },
  aiGenerate: async (payload: AiGenerateInput) => {
    const response = await api.post<ApiResponse<AiGenerateResult>>('/content/ai/generate', payload);
    return response.data.data;
  },
  licenses: async () => {
    const response = await api.get<ApiResponse<ClientLicense[]>>('/content/licenses');
    return response.data.data;
  },
  licenseCreate: async (payload: {
    clientName: string;
    clinicCode?: string | null;
    mobileApiUrl?: string | null;
    productCode?: string;
    contactEmail?: string;
    contactPhone?: string;
    instanceUrl?: string;
    planCode?: string;
    planName?: string;
    status?: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
    validUntil?: string | null;
    notes?: string;
    entitlements?: Partial<LicenseEntitlements>;
    quotas?: Partial<LicenseQuotas>;
  }) => {
    const response = await api.post<ApiResponse<ClientLicense>>('/content/licenses', payload);
    return response.data.data;
  },
  licenseUpdate: async (
    id: string,
    payload: Partial<{
      clientName: string;
      clinicCode: string | null;
      autoGenerateClinicCode: boolean;
      mobileApiUrl: string | null;
      contactEmail: string | null;
      contactPhone: string | null;
      instanceUrl: string | null;
      planCode: string;
      planName: string;
      status: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED';
      validUntil: string | null;
      notes: string | null;
      entitlements: Partial<LicenseEntitlements>;
      quotas: Partial<LicenseQuotas>;
    }>
  ) => {
    const response = await api.put<ApiResponse<ClientLicense>>(`/content/licenses/${id}`, payload);
    return response.data.data;
  },
  licenseRotateKey: async (id: string) => {
    const response = await api.post<ApiResponse<ClientLicense>>(`/content/licenses/${id}/rotate-key`);
    return response.data.data;
  },
  licenseUsage: async (id: string) => {
    const response = await api.get<
      ApiResponse<{ monthlyUsage: Record<string, number>; events: ClientLicenseUsageEvent[] }>
    >(`/content/licenses/${id}/usage`);
    return response.data.data;
  },
  licenseDelete: async (id: string) => {
    await api.delete(`/content/licenses/${id}`);
  },
  hubSettings: async () => {
    const response = await api.get<ApiResponse<any>>('/content/licenses/hub-settings');
    return response.data.data;
  },
  hubSettingsUpdate: async (payload: {
    aiProvider?: string;
    aiModel?: string;
    config?: Record<string, string>;
  }) => {
    const response = await api.put<ApiResponse<any>>('/content/licenses/hub-settings', payload);
    return response.data.data;
  },
};
