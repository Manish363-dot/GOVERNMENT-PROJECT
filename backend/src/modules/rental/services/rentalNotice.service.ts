import { S3Client, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { rentalPrisma, withRentalDbRetry } from '../../../shared/config/rentalPrisma';
import { rentalCache } from '../utils/rentalCache.util';
import {
  buildRentalNoticeWhatsAppPayload,
  getWhatsAppConfigStatus,
  sendWhatsAppRentalNotice,
} from '../../../shared/notifications/whatsapp.service';

const noticeS3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const extractNoticeS3Key = (attachmentUrl?: string | null): string | null => {
  if (!attachmentUrl) return null;
  if (attachmentUrl.includes('.amazonaws.com/')) {
    try {
      const parsed = new URL(attachmentUrl);
      const pathname = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
      return pathname || null;
    } catch {
      return null;
    }
  }
  const idx = attachmentUrl.indexOf('rental/notices/');
  return idx >= 0 ? decodeURIComponent(attachmentUrl.slice(idx).split('?')[0]) : null;
};

const resolvePresignedNoticeUrl = async (attachmentUrl?: string | null): Promise<string | null> => {
  if (!attachmentUrl) return null;
  const s3Key = extractNoticeS3Key(attachmentUrl);
  if (!s3Key) return attachmentUrl;
  try {
    const bucket = process.env.AWS_S3_BUCKET_NAME || 'zila-panchayat-images';
    const cmd = new GetObjectCommand({ Bucket: bucket, Key: s3Key });
    return await getSignedUrl(noticeS3, cmd, { expiresIn: 3600 });
  } catch (err) {
    console.warn('[Notice S3 Presign Warning]:', err);
    return attachmentUrl;
  }
};

export interface CreateNoticeDTO {
  title?: string;
  message: string;
  category: 'PUBLIC' | 'INDIVIDUAL';
  recipientUserId?: string;
  priority?: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  attachmentUrl?: string;
  expiresAt?: string;
  issueDate?: string;
  shopAddress?: string;
  dueAmount?: string;
  dueMonths?: string;
  skipWhatsApp?: boolean;
}

const extractDemandFromMessage = (message: string) => {
  const addrMatch = /दुकान\s*का\s*पता\s*[:：]\s*([^\n]+)/i.exec(message || '');
  const amtMatch = /बकाया\s*[:：]\s*([^\n]+)/i.exec(message || '');
  const monthMatch = /बकाया\s*महीने\s*[:：]\s*([^\n]+)/i.exec(message || '');
  return {
    shopAddress: addrMatch ? addrMatch[1].trim() : null,
    dueAmount: amtMatch ? amtMatch[1].trim() : null,
    dueMonths: monthMatch ? monthMatch[1].trim() : null,
  };
};

export class RentalNoticeService {
  /**
   * Create and publish a new notice (Public circular or Individual tenant notice)
   */
  async createNotice(adminId: string, dto: CreateNoticeDTO, clientIp?: string) {
    return withRentalDbRetry(async () => {
      const currentYear = new Date().getFullYear();
      const prefix = `ZPA-NOT-${currentYear}-`;
      const existingNotices = await rentalPrisma.rentalNotice.findMany({
        where: { notice_number: { startsWith: prefix } },
        select: { notice_number: true },
      });

      let maxSeq = 0;
      for (const item of existingNotices) {
        const tail = item.notice_number.slice(prefix.length);
        const parsed = parseInt(tail, 10);
        if (!Number.isNaN(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
      let nextSeq = maxSeq + 1;

      if (dto.category === 'INDIVIDUAL' && !dto.recipientUserId) {
        throw new Error('Recipient tenant ID is required for individual notices.');
      }

      let targetRecipient: {
        id: string;
        user_id: string;
        full_name: string;
        mobile: string;
        address: string | null;
        shopNumber: string | null;
      } | null = null;

      if (dto.category === 'INDIVIDUAL' && dto.recipientUserId) {
        const userRecord = await rentalPrisma.rentalUser.findUnique({
          where: { id: dto.recipientUserId },
          select: {
            id: true,
            user_id: true,
            full_name: true,
            mobile: true,
            permanent_address: true,
            current_address: true,
            assignments: {
              where: { is_active: true },
              select: {
                property: {
                  select: {
                    property_number: true,
                    address: true,
                    location: true,
                  },
                },
              },
              take: 1,
            },
          },
        });
        if (!userRecord) {
          throw new Error('Selected recipient tenant was not found.');
        }
        const activeProp = userRecord.assignments[0]?.property;
        const resolvedAddress =
          activeProp?.address ||
          activeProp?.location ||
          userRecord.current_address ||
          userRecord.permanent_address ||
          null;

        targetRecipient = {
          id: userRecord.id,
          user_id: userRecord.user_id,
          full_name: userRecord.full_name,
          mobile: userRecord.mobile,
          address: resolvedAddress,
          shopNumber: activeProp?.property_number || null,
        };
      }

      const publishedAtDate = dto.issueDate ? new Date(`${dto.issueDate}T10:00:00`) : new Date();

      let notice: any = null;
      let noticeNumber = `${prefix}${nextSeq.toString().padStart(4, '0')}`;

      const firstLine = dto.message.trim().split(/\r?\n/)[0]?.trim() || '';
      const resolvedTitle =
        dto.title?.trim() ||
        (firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine) ||
        'सार्वजनिक सूचना';

      for (let attempt = 0; attempt < 10; attempt++) {
        noticeNumber = `${prefix}${(nextSeq + attempt).toString().padStart(4, '0')}`;
        try {
          notice = await rentalPrisma.rentalNotice.create({
            data: {
              notice_number: noticeNumber,
              title: resolvedTitle,
              message: dto.message.trim(),
              category: dto.category,
              recipient_user_id: dto.category === 'INDIVIDUAL' ? dto.recipientUserId || null : null,
              priority: dto.priority || 'NORMAL',
              attachment_url: dto.attachmentUrl || null,
              published_at: !Number.isNaN(publishedAtDate.getTime()) ? publishedAtDate : new Date(),
              expires_at: dto.expiresAt ? new Date(dto.expiresAt) : null,
              created_by: adminId,
              is_published: true,
            },
          });
          break;
        } catch (err: any) {
          if (err?.code === 'P2002' && attempt < 9) {
            continue;
          }
          throw err;
        }
      }

      // Audit Log
      await rentalPrisma.rentalAdminAuditLog.create({
        data: {
          admin_id: adminId,
          action: 'NOTICE_ISSUED',
          target_entity: 'RentalNotice',
          target_id: notice.id,
          after_state: JSON.stringify({
            noticeNumber,
            title: notice.title,
            category: notice.category,
            recipient: notice.recipient_user_id,
          }),
          ip_address: clientIp || 'Unknown',
        },
      });

      rentalCache.invalidate('notices:');

      let whatsapp: {
        sent: boolean;
        messageId?: string;
        errorCode?: number;
        mobile: string;
        whatsappUrl: string;
        error?: string;
      } | null = null;

      if (dto.category === 'INDIVIDUAL' && targetRecipient?.mobile && !dto.skipWhatsApp) {
        const parsedDemand = extractDemandFromMessage(notice.message);
        const waRes = await sendWhatsAppRentalNotice(targetRecipient.mobile, {
          noticeNumber: notice.notice_number,
          title: notice.title,
          message: notice.message,
          priority: notice.priority,
          tenantName: targetRecipient.full_name,
          tenantAddress: targetRecipient.address,
          shopNumber: targetRecipient.shopNumber,
          shopAddressOverride: dto.shopAddress || parsedDemand.shopAddress,
          issueDate: notice.published_at,
          dueAmount: dto.dueAmount || parsedDemand.dueAmount,
          dueMonths: dto.dueMonths || parsedDemand.dueMonths,
        });
        whatsapp = {
          sent: waRes.success,
          messageId: waRes.messageId,
          errorCode: waRes.errorCode,
          mobile: targetRecipient.mobile,
          whatsappUrl: waRes.whatsappUrl,
          error: waRes.error,
        };
      }

      return {
        ...notice,
        noticeNumber: notice.notice_number,
        publishedAt: notice.published_at,
        recipient: targetRecipient
          ? {
              id: targetRecipient.id,
              userCode: targetRecipient.user_id,
              fullName: targetRecipient.full_name,
              mobile: targetRecipient.mobile,
              address: targetRecipient.address,
              shopNumber: targetRecipient.shopNumber,
            }
          : null,
        whatsapp,
      };
    });
  }

  /**
   * List notices:
   * - Public notices: available to everyone
   * - Tenant notices: if tenantUserId is specified, returns public notices + notices addressed to that tenant
   * - Admin: returns all notices with filters
   */
  async listNotices(params: {
    category?: string;
    tenantUserId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const catKey = params.category || 'ALL';
    const userKey = params.tenantUserId || '';
    const searchKey = (params.search || '').trim().toLowerCase();
    const cacheKey = `notices:${catKey}:${userKey}:${page}:${limit}:${searchKey}`;

    return rentalCache.getOrSet(cacheKey, 15_000, () =>
      withRentalDbRetry(async () => {
        const skip = (page - 1) * limit;

        const where: any = { is_published: true };

        if (params.tenantUserId) {
          where.OR = [
            { category: 'PUBLIC' },
            { recipient_user_id: params.tenantUserId },
          ];
        } else if (params.category && params.category !== 'ALL') {
          where.category = params.category;
        }

        if (params.search && params.search.trim()) {
          const s = params.search.trim();
          where.title = { contains: s, mode: 'insensitive' };
        }

        const [total, notices] = await Promise.all([
          rentalPrisma.rentalNotice.count({ where }),
          rentalPrisma.rentalNotice.findMany({
            where,
            include: {
              recipient: {
                select: {
                  id: true,
                  user_id: true,
                  full_name: true,
                  mobile: true,
                  permanent_address: true,
                  current_address: true,
                  assignments: {
                    where: { is_active: true },
                    select: {
                      property: {
                        select: {
                          property_number: true,
                          address: true,
                          location: true,
                        },
                      },
                    },
                    take: 1,
                  },
                },
              },
            },
            orderBy: [{ priority: 'desc' }, { published_at: 'desc' }],
            skip,
            take: limit,
          }),
        ]);

        const formatted = await Promise.all(
          notices.map(async (n) => {
            const activeProp = n.recipient?.assignments?.[0]?.property;
            const resolvedAddress = n.recipient
              ? activeProp?.address ||
                activeProp?.location ||
                n.recipient.current_address ||
                n.recipient.permanent_address ||
                null
              : null;
            const shopNumber = activeProp?.property_number || null;

            const recipient = n.recipient
              ? {
                  id: n.recipient.id,
                  userCode: n.recipient.user_id,
                  fullName: n.recipient.full_name,
                  mobile: n.recipient.mobile,
                  address: resolvedAddress,
                  shopNumber,
                }
              : null;
            const parsedDemand = extractDemandFromMessage(n.message);
            const whatsappUrl =
              n.category === 'INDIVIDUAL' && recipient?.mobile
                ? buildRentalNoticeWhatsAppPayload(recipient.mobile, {
                    noticeNumber: n.notice_number,
                    title: n.title,
                    message: n.message,
                    priority: n.priority,
                    tenantName: recipient.fullName,
                    tenantAddress: recipient.address,
                    shopNumber: recipient.shopNumber,
                    shopAddressOverride: parsedDemand.shopAddress,
                    issueDate: n.published_at,
                    dueAmount: parsedDemand.dueAmount,
                    dueMonths: parsedDemand.dueMonths,
                  }).whatsappUrl
                : null;
            const signedAttachmentUrl = await resolvePresignedNoticeUrl(n.attachment_url);

            return {
              id: n.id,
              noticeNumber: n.notice_number,
              title: n.title,
              message: n.message,
              category: n.category,
              priority: n.priority,
              attachmentUrl: signedAttachmentUrl,
              publishedAt: n.published_at,
              expiresAt: n.expires_at,
              recipient,
              whatsappUrl,
            };
          })
        );

        return {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          data: formatted,
        };
      })
    );
  }

  /**
   * Delete or unpublish a notice (Admin only)
   */
  async deleteNotice(adminId: string, noticeId: string, clientIp?: string) {
    return withRentalDbRetry(async () => {
      const notice = await rentalPrisma.rentalNotice.delete({
        where: { id: noticeId },
      });

      const s3Key = extractNoticeS3Key(notice.attachment_url);
      let s3Deleted = false;
      if (s3Key) {
        const bucket = process.env.AWS_S3_BUCKET_NAME || 'zila-panchayat-images';
        try {
          await noticeS3.send(new DeleteObjectCommand({ Bucket: bucket, Key: s3Key }));
          s3Deleted = true;
          console.log(`[Notice S3] Deleted attachment key: ${s3Key}`);
        } catch (err) {
          console.warn('[Notice S3 Delete Warning]:', err);
        }
      }

      await rentalPrisma.rentalAdminAuditLog.create({
        data: {
          admin_id: adminId,
          action: 'NOTICE_DELETED',
          target_entity: 'RentalNotice',
          target_id: noticeId,
          after_state: JSON.stringify({
            noticeNumber: notice.notice_number,
            deletedS3Key: s3Deleted ? s3Key : null,
          }),
          ip_address: clientIp || 'Unknown',
        },
      });

      rentalCache.invalidate('notices:');
      return {
        success: true,
        s3Deleted,
        message: 'Notice and any attached S3 file deleted successfully.',
      };
    });
  }

  /**
   * Meta WhatsApp Cloud API configuration status
   */
  getWhatsAppStatus() {
    return getWhatsAppConfigStatus();
  }

  /**
   * Manually trigger / resend an existing INDIVIDUAL notice via Meta WhatsApp Cloud API
   */
  async resendWhatsAppNotice(adminId: string, noticeId: string, clientIp?: string) {
    return withRentalDbRetry(async () => {
      const notice = await rentalPrisma.rentalNotice.findUnique({
        where: { id: noticeId },
        include: {
          recipient: {
            select: {
              id: true,
              user_id: true,
              full_name: true,
              mobile: true,
              permanent_address: true,
              current_address: true,
              assignments: {
                where: { is_active: true },
                select: {
                  property: {
                    select: {
                      property_number: true,
                      address: true,
                      location: true,
                    },
                  },
                },
                take: 1,
              },
            },
          },
        },
      });

      if (!notice) {
        throw new Error('Notice not found.');
      }

      if (notice.category !== 'INDIVIDUAL' || !notice.recipient?.mobile) {
        throw new Error('Only individual tenant notices with a registered mobile number can be sent via WhatsApp API.');
      }

      const activeProp = notice.recipient.assignments[0]?.property;
      const shopNumber = activeProp?.property_number || null;
      const tenantAddress =
        activeProp?.address ||
        activeProp?.location ||
        notice.recipient.current_address ||
        notice.recipient.permanent_address ||
        null;

      const parsedDemand = extractDemandFromMessage(notice.message);
      let resolvedDueAmount = parsedDemand.dueAmount;
      let resolvedDueMonths = parsedDemand.dueMonths;

      if (!resolvedDueAmount || !resolvedDueMonths) {
        const unpaidBills = await rentalPrisma.rentalBill.findMany({
          where: {
            user_id: notice.recipient.id,
            status: { in: ['PENDING', 'OVERDUE', 'PARTIALLY_PAID'] },
            balance_due: { gt: 0 },
          },
          orderBy: { billing_month: 'asc' },
        });
        const totalBal = Math.round(
          unpaidBills.reduce((s, b) => s + Number(b.balance_due || 0), 0)
        );
        if (!resolvedDueAmount) {
          resolvedDueAmount = `₹${totalBal.toLocaleString('en-IN')}`;
        }
        if (!resolvedDueMonths) {
          resolvedDueMonths =
            unpaidBills.length > 0
              ? `${unpaidBills.length} (${unpaidBills.map((b) => b.billing_month).join(', ')})`
              : '0';
        }
      }

      const waRes = await sendWhatsAppRentalNotice(notice.recipient.mobile, {
        noticeNumber: notice.notice_number,
        title: notice.title,
        message: notice.message,
        priority: notice.priority,
        tenantName: notice.recipient.full_name,
        tenantAddress,
        shopNumber,
        shopAddressOverride: parsedDemand.shopAddress,
        issueDate: notice.published_at,
        dueAmount: resolvedDueAmount,
        dueMonths: resolvedDueMonths,
      });

      if (waRes.success) {
        await rentalPrisma.rentalAdminAuditLog
          .create({
            data: {
              admin_id: adminId,
              action: 'NOTICE_WHATSAPP_SENT',
              target_entity: 'RentalNotice',
              target_id: notice.id,
              after_state: JSON.stringify({
                noticeNumber: notice.notice_number,
                mobile: notice.recipient.mobile,
                messageId: waRes.messageId || null,
              }),
              ip_address: clientIp || 'Unknown',
            },
          })
          .catch(() => {});
      }

      return {
        sent: waRes.success,
        messageId: waRes.messageId,
        errorCode: waRes.errorCode,
        error: waRes.error,
        mobile: notice.recipient.mobile,
        tenantName: notice.recipient.full_name,
        whatsappUrl: waRes.whatsappUrl,
      };
    });
  }
}

export const rentalNoticeService = new RentalNoticeService();
