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

export type AiGenerateInput = {
  type: 'BLOG' | 'SOCIAL' | 'GENERAL';
  topic: string;
  keywords?: string;
  tone?: string;
  audience?: string;
  length?: 'SHORT' | 'MEDIUM' | 'LONG';
};
