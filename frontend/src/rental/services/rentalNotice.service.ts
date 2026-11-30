import { api } from '@/services/api';

export interface NoticeItem {
  id: string;
  noticeNumber: string;
  title: string;
  message: string;
  category: 'PUBLIC' | 'INDIVIDUAL';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  attachmentUrl?: string | null;
  publishedAt: string;
  expiresAt?: string | null;
  recipient?: {
    id: string;
    userCode: string;
    fullName: string;
    mobile: string;
    address?: string | null;
    shopNumber?: string | null;
  } | null;
  whatsappUrl?: string | null;
}

export interface NoticeCreateResponse extends NoticeItem {
  whatsapp?: {
    sent: boolean;
    messageId?: string;
    errorCode?: number;
    mobile: string;
    whatsappUrl: string;
    error?: string;
  } | null;
}

export interface WhatsAppApiStatus {
  configured: boolean;
  apiVersion: string;
  phoneNumberIdMasked: string | null;
  rentalTemplate: string | null;
}

export interface WhatsAppSendResult {
  noticeId: string;
  noticeNumber: string;
  sent: boolean;
  messageId?: string;
  errorCode?: number;
  mobile: string;
  whatsappUrl: string;
  error?: string;
}

export interface NoticeListResponse {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  data: NoticeItem[];
}

export interface CreateNoticeInput {
  title?: string;
  message: string;
  category: 'PUBLIC' | 'INDIVIDUAL';
  recipientUserId?: string;
  priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  attachmentUrl?: string;
  attachmentFile?: File | null;
  expiresAt?: string;
  issueDate?: string;
  shopAddress?: string;
  dueAmount?: string;
  dueMonths?: string;
  skipWhatsApp?: boolean;
}

export const rentalNoticeApi = {
  createNotice: (data: CreateNoticeInput) => {
    if (data.attachmentFile) {
      const fd = new FormData();
      if (data.title) fd.append('title', data.title);
      fd.append('message', data.message);
      fd.append('category', data.category);
      if (data.recipientUserId) fd.append('recipientUserId', data.recipientUserId);
      if (data.priority) fd.append('priority', data.priority);
      if (data.expiresAt) fd.append('expiresAt', data.expiresAt);
      if (data.issueDate) fd.append('issueDate', data.issueDate);
      if (data.shopAddress) fd.append('shopAddress', data.shopAddress);
      if (data.dueAmount) fd.append('dueAmount', data.dueAmount);
      if (data.dueMonths) fd.append('dueMonths', data.dueMonths);
      fd.append('attachment', data.attachmentFile);
      return api.upload<{ success: boolean; data: NoticeCreateResponse; message: string }>(
        '/rental/notices',
        fd,
        'POST'
      );
    }
    const { attachmentFile: _unused, ...jsonBody } = data;
    return api.post<{ success: boolean; data: NoticeCreateResponse; message: string }>(
      '/rental/notices',
      jsonBody
    );
  },

  listNotices: (params: { category?: string; search?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params.category) query.set('category', params.category);
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', params.page.toString());
    if (params.limit) query.set('limit', params.limit.toString());
    return api.get<{ success: boolean; data: NoticeListResponse }>(`/rental/notices?${query.toString()}`);
  },

  deleteNotice: (id: string) =>
    api.delete<{ success: boolean; message: string }>(`/rental/notices/${id}`),

  getWhatsAppStatus: () =>
    api.get<{ success: boolean; data: WhatsAppApiStatus }>('/rental/notices/whatsapp-status', {
      force: true,
    }),

  sendWhatsAppNotice: (id: string) =>
    api.post<{ success: boolean; data: WhatsAppSendResult; message: string }>(
      `/rental/notices/${id}/send-whatsapp`,
      {}
    ),
};
