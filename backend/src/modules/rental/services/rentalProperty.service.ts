import { rentalPrisma, withRentalDbRetry } from '../../../shared/config/rentalPrisma';
import { normalizeDigitsToAscii } from '../../../shared/utils/transliterate.util';
import { calculateRentWithGst, resolveBillAmounts, RENTAL_GST_RATE } from '../utils/gst.util';
import { rentalCache } from '../utils/rentalCache.util';

const toMonthKey = (year: number, monthNum: number) =>
  `${year}-${String(monthNum).padStart(2, '0')}`;

const computeDueDate = (year: number, monthNum: number, startDate: Date): Date => {
  const startY = startDate.getFullYear();
  const startM = startDate.getMonth() + 1;
  if (year === startY && monthNum === startM && startDate.getDate() > 20) {
    return new Date(year, monthNum, 0, 23, 59, 59);
  }
  return new Date(year, monthNum - 1, 20, 23, 59, 59);
};
import { S3Client, DeleteObjectsCommand } from '@aws-sdk/client-s3';

const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const deleteShopS3Keys = async (keys: string[]) => {
  const valid = Array.from(new Set((keys || []).filter(Boolean)));
  if (valid.length === 0) return;
  const bucket = process.env.AWS_S3_BUCKET_NAME || 'zila-panchayat-images';
  try {
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: valid.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  } catch (err) {
    console.warn('[RentalProperty S3 Cleanup Warning]:', err);
  }
};

export interface CreatePropertyDTO {
  propertyName?: string;
  propertyType?: 'COMMERCIAL_SHOP' | 'ROADSIDE_STALL' | 'WAREHOUSE_GODOWN' | 'LAND_PARCEL' | 'OFFICE_SPACE' | 'OTHER';
  propertyNumber: string;
  location?: string;
  address: string;
  dimensionsSqft?: number;
  baseMonthlyRent: number;
  uploadedPhotos?: Array<{ url: string; key: string }>;
}

export interface UpdatePropertyDTO {
  propertyName?: string;
  propertyType?: 'COMMERCIAL_SHOP' | 'ROADSIDE_STALL' | 'WAREHOUSE_GODOWN' | 'LAND_PARCEL' | 'OFFICE_SPACE' | 'OTHER';
  propertyNumber?: string;
  location?: string;
  address?: string;
  dimensionsSqft?: number | null;
  baseMonthlyRent?: number;
  status?: 'VACANT' | 'ALLOTTED' | 'MAINTENANCE' | 'INACTIVE';
}

export class RentalPropertyService {
  /**
   * Create a new commercial property asset in Database A
   */
  async createProperty(adminId: string, dto: CreatePropertyDTO, clientIp?: string) {
    return withRentalDbRetry(async () => {
      // Generate unique Property ID: SHOP-MKT-XXXX or PROP-YYYY-XXXX
      const count = await rentalPrisma.rentalProperty.count();
      const prefix = dto.propertyType === 'ROADSIDE_STALL' ? 'STALL' : dto.propertyType === 'COMMERCIAL_SHOP' ? 'SHOP' : 'PROP';
      const cleanNum = dto.propertyNumber.trim().replace(/\s+/g, '-').toUpperCase();
      const propertyId = `${prefix}-${cleanNum}-${(count + 1).toString().padStart(3, '0')}`;

      // Check duplicate shop code
      const existing = await rentalPrisma.rentalProperty.findFirst({
        where: {
          property_number: dto.propertyNumber.trim(),
        },
      });

      if (existing) {
        throw new Error(`Shop code ${dto.propertyNumber.trim()} is already registered.`);
      }

      // Preserve user-entered text (translation happens explicitly via the Globe button only) and keep 123 digits
      const hasCustomName = Boolean(dto.propertyName && dto.propertyName.trim());
      const hasCustomLocation = Boolean(dto.location && dto.location.trim());

      const finalAddress = normalizeDigitsToAscii(dto.address.trim());
      const finalName = hasCustomName
        ? normalizeDigitsToAscii(dto.propertyName!.trim())
        : normalizeDigitsToAscii(dto.propertyNumber.trim());
      const finalLocation = hasCustomLocation
        ? normalizeDigitsToAscii(dto.location!.trim())
        : finalAddress;

      const photos = (dto.uploadedPhotos || []).slice(0, 3);
      const photoUrls = photos.map((p) => p.url);
      const photoKeys = photos.map((p) => p.key);

      const property = await rentalPrisma.rentalProperty.create({
        data: {
          property_id: propertyId,
          property_name: finalName,
          property_type: dto.propertyType || 'COMMERCIAL_SHOP',
          property_number: dto.propertyNumber.trim(),
          location: finalLocation,
          address: finalAddress,
          dimensions_sqft: dto.dimensionsSqft ? Number(dto.dimensionsSqft) : null,
          base_monthly_rent: Number(dto.baseMonthlyRent),
          photo_urls: photoUrls,
          photo_keys: photoKeys,
          status: 'VACANT',
        },
      });

      // Audit Log
      await rentalPrisma.rentalAdminAuditLog.create({
        data: {
          admin_id: adminId,
          action: 'PROPERTY_CREATED',
          target_entity: 'RentalProperty',
          target_id: property.id,
          after_state: JSON.stringify({
            propertyId: property.property_id,
            propertyNumber: property.property_number,
            location: property.location,
            baseRent: property.base_monthly_rent,
          }),
          ip_address: clientIp || 'Unknown',
        },
      });

      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:');
      return property;
    });
  }

  /**
   * List properties with search, type, and status filtering (flat queries + short cache)
   */
  async listProperties(params: {
    search?: string;
    status?: string;
    type?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const statusKey = params.status || 'ALL';
    const typeKey = params.type || 'ALL';
    const searchKey = (params.search || '').trim().toLowerCase();
    const cacheKey = `properties:${page}:${limit}:${statusKey}:${typeKey}:${searchKey}`;

    return rentalCache.getOrSet(cacheKey, 15_000, () =>
      withRentalDbRetry(async () => {
        const skip = (page - 1) * limit;

        const where: any = {};
        if (params.status && params.status !== 'ALL') {
          where.status = params.status;
        }
        if (params.type && params.type !== 'ALL') {
          where.property_type = params.type;
        }

        if (params.search && params.search.trim()) {
          const s = params.search.trim();
          where.OR = [
            { property_name: { contains: s, mode: 'insensitive' } },
            { property_number: { contains: s, mode: 'insensitive' } },
            { property_id: { contains: s, mode: 'insensitive' } },
            { location: { contains: s, mode: 'insensitive' } },
          ];
        }

        const [total, properties] = await Promise.all([
          rentalPrisma.rentalProperty.count({ where }),
          rentalPrisma.rentalProperty.findMany({
            where,
            select: {
              id: true,
              property_id: true,
              property_name: true,
              property_type: true,
              property_number: true,
              location: true,
              address: true,
              dimensions_sqft: true,
              base_monthly_rent: true,
              photo_urls: true,
              status: true,
            },
            orderBy: { created_at: 'desc' },
            skip,
            take: limit,
          }),
        ]);

        const propIds = properties.map((p) => p.id);
        const [activeAssignments, assignmentCounts] = propIds.length > 0
          ? await Promise.all([
              rentalPrisma.propertyAssignment.findMany({
                where: { property_id: { in: propIds }, is_active: true },
                select: {
                  property_id: true,
                  monthly_rent: true,
                  lease_start_date: true,
                  user: {
                    select: {
                      id: true,
                      user_id: true,
                      full_name: true,
                      mobile: true,
                      profile_photo_url: true,
                    },
                  },
                },
              }),
              rentalPrisma.propertyAssignment.groupBy({
                by: ['property_id', 'is_active'],
                where: { property_id: { in: propIds } },
                _count: { _all: true },
              }),
            ])
          : [[], []];

        const assignByProp = new Map(activeAssignments.map((a) => [a.property_id, a]));
        const countsByProp = new Map<string, { total: number; past: number }>();
        for (const row of assignmentCounts) {
          const entry = countsByProp.get(row.property_id) || { total: 0, past: 0 };
          const c = Number(row._count?._all || 0);
          entry.total += c;
          if (!row.is_active) entry.past += c;
          countsByProp.set(row.property_id, entry);
        }

        const formatted = properties.map((p) => {
          const currentAssignment = assignByProp.get(p.id);
          const propCounts = countsByProp.get(p.id) || { total: 0, past: 0 };
          return {
            id: p.id,
            propertyId: p.property_id,
            propertyName: p.property_name,
            propertyType: p.property_type,
            propertyNumber: p.property_number,
            location: p.location,
            address: p.address,
            dimensionsSqft: p.dimensions_sqft,
            baseMonthlyRent: Number(p.base_monthly_rent),
            photoUrls: p.photo_urls || [],
            status: p.status,
            totalAllotmentsCount: propCounts.total,
            pastAllotmentsCount: propCounts.past,
            currentTenant: currentAssignment
              ? {
                  userId: currentAssignment.user.id,
                  userCode: currentAssignment.user.user_id,
                  fullName: currentAssignment.user.full_name,
                  mobile: currentAssignment.user.mobile,
                  profilePhotoUrl: currentAssignment.user.profile_photo_url,
                  activeRent: Number(currentAssignment.monthly_rent),
                  leaseStartDate: currentAssignment.lease_start_date,
                }
              : null,
          };
        });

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
   * Get single property details with assignment history & rent revision records
   */
  async getPropertyDetails(propertyId: string) {
    return withRentalDbRetry(async () => {
      const property = await rentalPrisma.rentalProperty.findUnique({
        where: { id: propertyId },
        include: {
          assignments: {
            include: {
              user: {
                select: {
                  id: true,
                  user_id: true,
                  full_name: true,
                  mobile: true,
                  profile_photo_url: true,
                },
              },
            },
            orderBy: { created_at: 'desc' },
          },
          rentChangeHistory: {
            include: {
              user: {
                select: {
                  id: true,
                  user_id: true,
                  full_name: true,
                },
              },
            },
            orderBy: { effective_date: 'desc' },
          },
        },
      });

      if (!property) {
        throw new Error('Property asset not found.');
      }

      return property;
    });
  }

  /**
   * Allot / Assign property to a registered tenant
   */
  async assignProperty(
    adminId: string,
    data: {
      propertyId: string;
      userId: string;
      monthlyRent?: number;
      leaseStartDate: string;
      leaseEndDate?: string;
    },
    clientIp?: string
  ) {
    return withRentalDbRetry(async () => {
      const { propertyId, userId, monthlyRent, leaseStartDate, leaseEndDate } = data;

      return rentalPrisma.$transaction(async (tx) => {
        const property = await tx.rentalProperty.findUnique({
          where: { id: propertyId },
        });

        if (!property) {
          throw new Error('Property not found.');
        }

        if (property.status === 'ALLOTTED') {
          throw new Error(`Property ${property.property_number} is already allotted to an active tenant.`);
        }

        const user = await tx.rentalUser.findUnique({
          where: { id: userId },
        });

        if (!user) {
          throw new Error('Tenant record not found.');
        }

        if (user.status !== 'ACTIVE') {
          throw new Error('Cannot allot property to an inactive tenant.');
        }

        const agreedRent = monthlyRent ? Number(monthlyRent) : Number(property.base_monthly_rent);

        const assignment = await tx.propertyAssignment.create({
          data: {
            property_id: property.id,
            user_id: user.id,
            monthly_rent: agreedRent,
            allotment_date: new Date(leaseStartDate),
            lease_start_date: new Date(leaseStartDate),
            lease_end_date: leaseEndDate ? new Date(leaseEndDate) : null,
            is_active: true,
            assigned_by: adminId,
          },
        });

        await tx.rentalProperty.update({
          where: { id: property.id },
          data: { status: 'ALLOTTED' },
        });

        await tx.rentalAdminAuditLog.create({
          data: {
            admin_id: adminId,
            action: 'PROPERTY_ALLOTTED',
            target_entity: 'PropertyAssignment',
            target_id: assignment.id,
            after_state: JSON.stringify({
              propertyId: property.property_id,
              userId: user.user_id,
              rent: agreedRent,
              leaseStart: leaseStartDate,
            }),
            ip_address: clientIp || 'Unknown',
          },
        });

        return assignment;
      });
    }).then((res) => {
      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:');
      return res;
    });
  }

  /**
   * Unassign / Vacate a commercial property
   */
  async unassignProperty(adminId: string, propertyId: string, reason: string, clientIp?: string) {
    return withRentalDbRetry(async () => {
      return rentalPrisma.$transaction(async (tx) => {
        const activeAssignment = await tx.propertyAssignment.findFirst({
          where: { property_id: propertyId, is_active: true },
        });

        if (!activeAssignment) {
          throw new Error('No active assignment found for this property.');
        }

        await tx.propertyAssignment.update({
          where: { id: activeAssignment.id },
          data: {
            is_active: false,
            deactivated_at: new Date(),
            deactivation_reason: reason.trim(),
          },
        });

        await tx.rentalProperty.update({
          where: { id: propertyId },
          data: { status: 'VACANT' },
        });

        await tx.rentalAdminAuditLog.create({
          data: {
            admin_id: adminId,
            action: 'PROPERTY_VACATED',
            target_entity: 'PropertyAssignment',
            target_id: activeAssignment.id,
            reason: reason.trim(),
            ip_address: clientIp || 'Unknown',
          },
        });

        return { success: true, message: 'Property vacated successfully and marked VACANT.' };
      });
    }).then((res) => {
      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:');
      return res;
    });
  }

  /**
   * Change Rent with Full Historical Integrity & Audit Trail
   * As specified: Issued bills and settled ledgers remain unaltered.
   * New rent takes effect strictly from the effective date forward.
   */
  async changeRent(
    adminId: string,
    data: {
      propertyId: string;
      userId: string;
      newRent: number;
      effectiveDate: string;
      reason: string;
      requestedBy?: string;
    },
    clientIp?: string
  ) {
    return withRentalDbRetry(async () => {
      const { propertyId, userId, newRent, effectiveDate, reason, requestedBy } = data;

      return rentalPrisma.$transaction(async (tx) => {
        const assignment = await tx.propertyAssignment.findFirst({
          where: {
            property_id: propertyId,
            user_id: userId,
            is_active: true,
          },
        });

        if (!assignment) {
          throw new Error('Active property assignment not found for this tenant.');
        }

        const previousRent = Number(assignment.monthly_rent);
        const revisedRent = Number(newRent);

        if (previousRent === revisedRent) {
          throw new Error('The new rent amount must be different from the current rent amount.');
        }

        // 1. Record in RentChangeHistory (append-only)
        const historyRecord = await tx.rentChangeHistory.create({
          data: {
            user_id: userId,
            property_id: propertyId,
            previous_rent: previousRent,
            new_rent: revisedRent,
            effective_date: new Date(effectiveDate),
            reason: reason.trim(),
            approved_by: adminId,
            requested_by: requestedBy || null,
          },
        });

        // 2. Update active assignment monthly rent
        await tx.propertyAssignment.update({
          where: { id: assignment.id },
          data: { monthly_rent: revisedRent },
        });

        // 3. Update base rent on property if applicable
        await tx.rentalProperty.update({
          where: { id: propertyId },
          data: { base_monthly_rent: revisedRent },
        });

        // 4. Record Admin Audit Log
        await tx.rentalAdminAuditLog.create({
          data: {
            admin_id: adminId,
            action: 'RENT_REVISED',
            target_entity: 'RentChangeHistory',
            target_id: historyRecord.id,
            reason: reason.trim(),
            before_state: JSON.stringify({ previousRent }),
            after_state: JSON.stringify({ newRent: revisedRent, effectiveDate }),
            ip_address: clientIp || 'Unknown',
          },
        });

        return {
          historyId: historyRecord.id,
          previousRent,
          newRent: revisedRent,
          effectiveDate,
          reason,
        };
      });
    }).then((res) => {
      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:');
      return res;
    });
  }

  /**
   * Public endpoint: returns ONLY currently VACANT (available, unallotted) shops for the Landing Page.
   * Automatically excludes any shop the moment it is allotted to a tenant.
   */
  async listPublicAvailableProperties() {
    return rentalCache.getOrSet('properties:public:available', 10_000, () =>
      withRentalDbRetry(async () => {
        const vacantProps = await rentalPrisma.rentalProperty.findMany({
          where: {
            status: 'VACANT',
            assignments: {
              none: { is_active: true },
            },
          },
          select: {
            id: true,
            property_id: true,
            property_name: true,
            property_type: true,
            property_number: true,
            location: true,
            address: true,
            dimensions_sqft: true,
            base_monthly_rent: true,
            photo_urls: true,
            created_at: true,
          },
          orderBy: { created_at: 'desc' },
        });

        return vacantProps.map((p) => ({
          id: p.id,
          propertyId: p.property_id,
          propertyName: p.property_name,
          propertyType: p.property_type,
          propertyNumber: p.property_number,
          location: p.location,
          address: p.address,
          dimensionsSqft: p.dimensions_sqft,
          baseMonthlyRent: Number(p.base_monthly_rent),
          photoUrls: p.photo_urls || [],
          createdAt: p.created_at,
        }));
      })
    );
  }

  /**
   * Update up to 3 photos on an existing property (adds new S3 photos & deletes removed S3 keys)
   */
  async updatePropertyPhotos(
    adminId: string,
    propertyId: string,
    keepUrls: string[],
    newPhotos: Array<{ url: string; key: string }>,
    clientIp?: string
  ) {
    return withRentalDbRetry(async () => {
      const property = await rentalPrisma.rentalProperty.findUnique({
        where: { id: propertyId },
        select: {
          id: true,
          property_number: true,
          photo_urls: true,
          photo_keys: true,
        },
      });

      if (!property) {
        throw new Error('Property not found.');
      }

      const existingUrls = property.photo_urls || [];
      const existingKeys = property.photo_keys || [];

      const keptUrls: string[] = [];
      const keptKeys: string[] = [];
      const keysToDelete: string[] = [];

      existingUrls.forEach((url, idx) => {
        const key = existingKeys[idx] || '';
        if (keepUrls.includes(url)) {
          keptUrls.push(url);
          keptKeys.push(key);
        } else if (key) {
          keysToDelete.push(key);
        }
      });

      const finalUrls = [...keptUrls, ...newPhotos.map((p) => p.url)].slice(0, 3);
      const finalKeys = [...keptKeys, ...newPhotos.map((p) => p.key)].slice(0, 3);

      const updated = await rentalPrisma.rentalProperty.update({
        where: { id: propertyId },
        data: {
          photo_urls: finalUrls,
          photo_keys: finalKeys,
        },
      });

      if (keysToDelete.length > 0) {
        await deleteShopS3Keys(keysToDelete);
      }

      await rentalPrisma.rentalAdminAuditLog.create({
        data: {
          admin_id: adminId,
          action: 'PROPERTY_PHOTOS_UPDATED',
          target_entity: 'RentalProperty',
          target_id: propertyId,
          after_state: JSON.stringify({
            propertyNumber: property.property_number,
            photoCount: finalUrls.length,
          }),
          ip_address: clientIp || 'Unknown',
        },
      });

      rentalCache.invalidate('properties:', 'overview:', 'analytics:');
      return {
        id: updated.id,
        photoUrls: updated.photo_urls,
      };
    });
  }

  /**
   * Update shop / commercial property asset details in Database A
   */
  async updateProperty(
    adminId: string,
    propertyId: string,
    dto: UpdatePropertyDTO,
    clientIp?: string
  ) {
    return withRentalDbRetry(async () => {
      const existing = await rentalPrisma.rentalProperty.findUnique({
        where: { id: propertyId },
        include: {
          assignments: {
            where: { is_active: true },
            select: { id: true },
          },
        },
      });

      if (!existing) {
        throw new Error('Property asset not found.');
      }

      const nextPropertyNumber =
        dto.propertyNumber !== undefined
          ? normalizeDigitsToAscii(dto.propertyNumber.trim())
          : existing.property_number;

      if (!nextPropertyNumber) {
        throw new Error('Shop code is required.');
      }

      if (nextPropertyNumber.toLowerCase() !== existing.property_number.toLowerCase()) {
        const duplicate = await rentalPrisma.rentalProperty.findFirst({
          where: {
            id: { not: propertyId },
            property_number: { equals: nextPropertyNumber, mode: 'insensitive' },
          },
          select: { id: true },
        });

        if (duplicate) {
          throw new Error(`Shop code ${nextPropertyNumber} is already registered.`);
        }
      }

      const nextAddress =
        dto.address !== undefined
          ? normalizeDigitsToAscii(dto.address.trim())
          : existing.address;

      const nextLocation =
        dto.location !== undefined
          ? dto.location.trim()
            ? normalizeDigitsToAscii(dto.location.trim())
            : nextAddress
          : dto.address !== undefined
            ? nextAddress
            : existing.location;

      const nextName =
        dto.propertyName !== undefined
          ? dto.propertyName.trim()
            ? normalizeDigitsToAscii(dto.propertyName.trim())
            : nextPropertyNumber
          : existing.property_name;

      const nextType = dto.propertyType ?? existing.property_type;
      const nextDimensions =
        dto.dimensionsSqft !== undefined
          ? dto.dimensionsSqft === null
            ? null
            : Number(dto.dimensionsSqft)
          : existing.dimensions_sqft;
      const nextBaseRent =
        dto.baseMonthlyRent !== undefined
          ? Number(dto.baseMonthlyRent)
          : Number(existing.base_monthly_rent);

      const hasActiveAssignment = existing.assignments.length > 0;
      const nextStatus = dto.status ?? existing.status;

      if (nextStatus !== existing.status) {
        if (hasActiveAssignment && nextStatus === 'VACANT') {
          throw new Error('Cannot set status to VACANT while a tenant allotment is active. Please vacate the shop first.');
        }
        if (!hasActiveAssignment && nextStatus === 'ALLOTTED') {
          throw new Error('Cannot set status to ALLOTTED directly without assigning a tenant.');
        }
      }

      const updated = await rentalPrisma.$transaction(async (tx) => {
        const saved = await tx.rentalProperty.update({
          where: { id: propertyId },
          data: {
            property_name: nextName,
            property_type: nextType,
            property_number: nextPropertyNumber,
            location: nextLocation,
            address: nextAddress,
            dimensions_sqft: nextDimensions,
            base_monthly_rent: nextBaseRent,
            status: nextStatus,
          },
          select: {
            id: true,
            property_id: true,
            property_name: true,
            property_type: true,
            property_number: true,
            location: true,
            address: true,
            dimensions_sqft: true,
            base_monthly_rent: true,
            photo_urls: true,
            status: true,
          },
        });

        await tx.rentalAdminAuditLog.create({
          data: {
            admin_id: adminId,
            action: 'PROPERTY_UPDATED',
            target_entity: 'RentalProperty',
            target_id: propertyId,
            reason: `Property ${existing.property_number} details updated by admin`,
            before_state: JSON.stringify({
              propertyName: existing.property_name,
              propertyType: existing.property_type,
              propertyNumber: existing.property_number,
              location: existing.location,
              address: existing.address,
              dimensionsSqft: existing.dimensions_sqft,
              baseMonthlyRent: Number(existing.base_monthly_rent),
              status: existing.status,
            }),
            after_state: JSON.stringify({
              propertyName: saved.property_name,
              propertyType: saved.property_type,
              propertyNumber: saved.property_number,
              location: saved.location,
              address: saved.address,
              dimensionsSqft: saved.dimensions_sqft,
              baseMonthlyRent: Number(saved.base_monthly_rent),
              status: saved.status,
            }),
            ip_address: clientIp || 'Unknown',
          },
        });

        return saved;
      });

      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:', 'bills:');

      return {
        id: updated.id,
        propertyId: updated.property_id,
        propertyName: updated.property_name,
        propertyType: updated.property_type,
        propertyNumber: updated.property_number,
        location: updated.location,
        address: updated.address,
        dimensionsSqft: updated.dimensions_sqft,
        baseMonthlyRent: Number(updated.base_monthly_rent),
        photoUrls: updated.photo_urls || [],
        status: updated.status,
      };
    });
  }

  /**
   * Delete a commercial property asset permanently
   */
  async deleteProperty(adminId: string, propertyId: string, clientIp?: string) {
    return withRentalDbRetry(async () => {
      const property = await rentalPrisma.rentalProperty.findUnique({
        where: { id: propertyId },
        select: {
          id: true,
          property_number: true,
          property_name: true,
          location: true,
          photo_keys: true,
        },
      });

      if (!property) {
        throw new Error('Property not found');
      }

      return rentalPrisma.$transaction(
        async (tx) => {
          await Promise.all([
            tx.propertyAssignment.deleteMany({ where: { property_id: propertyId } }),
            tx.rentChangeHistory.deleteMany({ where: { property_id: propertyId } }),
            tx.rentalReceipt.deleteMany({ where: { property_id: propertyId } }),
            tx.paymentAuditTrail.deleteMany({ where: { property_id: propertyId } }),
            tx.rentalLedgerEntry.deleteMany({ where: { property_id: propertyId } }),
          ]);

          await Promise.all([
            tx.rentalPayment.deleteMany({ where: { property_id: propertyId } }),
            tx.rentalBill.deleteMany({ where: { property_id: propertyId } }),
          ]);

          await Promise.all([
            tx.rentalProperty.delete({ where: { id: propertyId } }),
            tx.rentalAdminAuditLog.create({
              data: {
                admin_id: adminId,
                action: 'PROPERTY_DELETED',
                target_entity: 'RentalProperty',
                target_id: propertyId,
                reason: `Property ${property.property_number} (${property.property_name}) deleted by admin`,
                before_state: JSON.stringify({
                  propertyNumber: property.property_number,
                  propertyName: property.property_name,
                  location: property.location,
                }),
                after_state: JSON.stringify({ deleted: true }),
                ip_address: clientIp || 'Unknown',
              },
            }),
          ]);

          return { success: true, message: 'Property deleted successfully', photoKeys: property.photo_keys || [] };
        },
        { maxWait: 10000, timeout: 30000 }
      );
    }).then(async (res) => {
      if (res.photoKeys && res.photoKeys.length > 0) {
        await deleteShopS3Keys(res.photoKeys);
      }
      rentalCache.invalidate('properties:', 'overview:', 'analytics:', 'tenants:', 'ledger:');
      return { success: res.success, message: res.message };
    });
  }

  /**
   * Get Chronological Rent Change Audit History for a property or tenant
   */
  async getRentHistory(filter: { propertyId?: string; userId?: string }) {
    return withRentalDbRetry(async () => {
      const where: any = {};
      if (filter.propertyId) where.property_id = filter.propertyId;
      if (filter.userId) where.user_id = filter.userId;

      return rentalPrisma.rentChangeHistory.findMany({
        where,
        include: {
          user: {
            select: { id: true, user_id: true, full_name: true, mobile: true },
          },
          property: {
            select: { id: true, property_id: true, property_number: true, location: true },
          },
        },
        orderBy: { effective_date: 'desc' },
      });
    });
  }

  /**
   * Get Complete Allotment History (Past & Current Allottees, Bills, Ledger & Rent Revisions)
   * for a specific commercial property with optional year/month/status/ledger/search filters.
   */
  async getAllotmentHistory(
    propertyId: string,
    filters?: {
      year?: string;
      month?: string;
      status?: string;
      ledgerStatus?: string;
      search?: string;
    }
  ) {
    return withRentalDbRetry(async () => {
      const property = await rentalPrisma.rentalProperty.findUnique({
        where: { id: propertyId },
        select: {
          id: true,
          property_id: true,
          property_name: true,
          property_type: true,
          property_number: true,
          location: true,
          address: true,
          dimensions_sqft: true,
          base_monthly_rent: true,
          status: true,
        },
      });

      if (!property) {
        throw new Error('Property asset not found.');
      }

      const [assignments, bills, ledgerEntries, rentRevisions] = await Promise.all([
        rentalPrisma.propertyAssignment.findMany({
          where: { property_id: propertyId },
          include: {
            user: {
              select: {
                id: true,
                user_id: true,
                full_name: true,
                mobile: true,
                email: true,
                profile_photo_url: true,
                permanent_address: true,
                current_address: true,
                aadhaar_masked: true,
                pan_masked: true,
                gst_number: true,
                status: true,
              },
            },
          },
          orderBy: [
            { is_active: 'desc' },
            { lease_start_date: 'desc' },
            { created_at: 'desc' },
          ],
        }),
        rentalPrisma.rentalBill.findMany({
          where: { property_id: propertyId },
          include: {
            receipts: {
              select: { receipt_number: true, issued_at: true },
              orderBy: { issued_at: 'desc' },
              take: 1,
            },
            payments: {
              where: { status: { in: ['SUCCESS', 'RECONCILED'] } },
              select: { payment_method: true, verified_at: true, created_at: true },
              orderBy: { created_at: 'desc' },
              take: 1,
            },
          },
          orderBy: [{ billing_month: 'desc' }, { created_at: 'desc' }],
        }),
        rentalPrisma.rentalLedgerEntry.findMany({
          where: { property_id: propertyId },
          orderBy: { created_at: 'desc' },
        }),
        rentalPrisma.rentChangeHistory.findMany({
          where: { property_id: propertyId },
          orderBy: { effective_date: 'desc' },
        }),
      ]);

      const adminIds = Array.from(
        new Set(assignments.map((a) => a.assigned_by).filter((v): v is string => Boolean(v)))
      );
      const admins =
        adminIds.length > 0
          ? await rentalPrisma.rentalAdmin.findMany({
              where: { id: { in: adminIds } },
              select: { id: true, full_name: true },
            })
          : [];
      const adminNameMap = new Map(admins.map((a) => [a.id, a.full_name]));

      const now = new Date();
      const curYear = now.getFullYear();
      const curMonthNum = now.getMonth() + 1;
      const curMonthStr = toMonthKey(curYear, curMonthNum);

      // Collect all distinct years across tenures, bills, and ledger entries
      const yearSet = new Set<number>();
      for (const a of assignments) {
        const startY = new Date(a.lease_start_date || a.allotment_date || a.created_at).getFullYear();
        const endY = !a.is_active
          ? new Date(a.deactivated_at || a.lease_end_date || now).getFullYear()
          : curYear;
        if (Number.isFinite(startY) && Number.isFinite(endY) && startY <= endY && endY - startY <= 50) {
          for (let y = startY; y <= endY; y++) {
            yearSet.add(y);
          }
        }
        yearSet.add(new Date(a.lease_start_date).getFullYear());
        if (a.deactivated_at) yearSet.add(new Date(a.deactivated_at).getFullYear());
        if (a.lease_end_date) yearSet.add(new Date(a.lease_end_date).getFullYear());
      }
      for (const b of bills) {
        if (b.billing_year) yearSet.add(Number(b.billing_year));
      }
      for (const l of ledgerEntries) {
        yearSet.add(new Date(l.created_at).getFullYear());
      }
      const availableYears = Array.from(yearSet)
        .filter((y) => Number.isFinite(y) && y > 1990)
        .sort((a, b) => b - a);

      // Group assignments by user_id to resolve bills/ledger entries without explicit assignment_id
      const assignmentsByUser = new Map<string, typeof assignments>();
      for (const a of assignments) {
        const list = assignmentsByUser.get(a.user_id) || [];
        list.push(a);
        assignmentsByUser.set(a.user_id, list);
      }

      const findAssignmentForUserDate = (userId: string, targetDate: Date): string | null => {
        const userAssigns = assignmentsByUser.get(userId);
        if (!userAssigns || userAssigns.length === 0) return null;
        if (userAssigns.length === 1) return userAssigns[0].id;

        const targetMs = targetDate.getTime();
        const match = userAssigns.find((a) => {
          const startMs = new Date(a.lease_start_date).setHours(0, 0, 0, 0);
          const endRaw = a.deactivated_at || a.lease_end_date;
          const endMs = endRaw ? new Date(endRaw).setHours(23, 59, 59, 999) : Number.MAX_SAFE_INTEGER;
          return targetMs >= startMs && targetMs <= endMs;
        });
        return (match || userAssigns[0]).id;
      };

      const billsByAssign = new Map<string, typeof bills>();
      for (const b of bills) {
        let targetAssignId = b.assignment_id && assignments.some((a) => a.id === b.assignment_id)
          ? b.assignment_id
          : null;
        if (!targetAssignId) {
          const [yStr, mStr] = (b.billing_month || '').split('-');
          const refDate =
            yStr && mStr
              ? new Date(Number(yStr), Math.max(0, Number(mStr) - 1), 15)
              : new Date(b.created_at);
          targetAssignId = findAssignmentForUserDate(b.user_id, refDate);
        }
        if (targetAssignId) {
          const list = billsByAssign.get(targetAssignId) || [];
          list.push(b);
          billsByAssign.set(targetAssignId, list);
        }
      }

      const ledgerByAssign = new Map<string, typeof ledgerEntries>();
      for (const l of ledgerEntries) {
        const billMatchAssignId = l.bill_id
          ? Array.from(billsByAssign.entries()).find(([, bList]) => bList.some((b) => b.id === l.bill_id))?.[0]
          : null;
        const targetAssignId = billMatchAssignId || findAssignmentForUserDate(l.user_id, new Date(l.created_at));
        if (targetAssignId) {
          const list = ledgerByAssign.get(targetAssignId) || [];
          list.push(l);
          ledgerByAssign.set(targetAssignId, list);
        }
      }

      const revisionsByAssign = new Map<string, typeof rentRevisions>();
      for (const r of rentRevisions) {
        const targetAssignId = findAssignmentForUserDate(r.user_id, new Date(r.effective_date));
        if (targetAssignId) {
          const list = revisionsByAssign.get(targetAssignId) || [];
          list.push(r);
          revisionsByAssign.set(targetAssignId, list);
        }
      }

      const statusFilter = (filters?.status || 'ALL').toUpperCase();
      const ledgerFilter = (filters?.ledgerStatus || 'ALL').toUpperCase();
      const yearStr = (filters?.year || 'ALL').trim();
      const monthStr = (filters?.month || 'ALL').trim();
      const searchQ = normalizeDigitsToAscii((filters?.search || '').trim()).toLowerCase();

      const hasYearFilter = yearStr !== 'ALL' && /^\d{4}$/.test(yearStr);
      const yearNum = hasYearFilter ? Number(yearStr) : null;
      const hasMonthFilter = monthStr !== 'ALL' && /^\d{1,2}$/.test(monthStr) && Number(monthStr) >= 1 && Number(monthStr) <= 12;
      const padMonth = hasMonthFilter ? monthStr.padStart(2, '0') : null;
      const monthNum = hasMonthFilter ? Number(monthStr) : null;

      let periodStart: Date | null = null;
      let periodEnd: Date | null = null;
      if (yearNum !== null && monthNum !== null) {
        periodStart = new Date(yearNum, monthNum - 1, 1, 0, 0, 0, 0);
        periodEnd = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);
      } else if (yearNum !== null) {
        periodStart = new Date(yearNum, 0, 1, 0, 0, 0, 0);
        periodEnd = new Date(yearNum, 11, 31, 23, 59, 59, 999);
      }

      const filteredAllotments = assignments
        .map((a) => {
          const rawBills = billsByAssign.get(a.id) || [];
          const rawLedger = ledgerByAssign.get(a.id) || [];
          const rawRevisions = revisionsByAssign.get(a.id) || [];

          // Status filter check
          if (statusFilter === 'ACTIVE' && !a.is_active) return null;
          if (statusFilter === 'PAST' && a.is_active) return null;

          // Search filter check
          if (searchQ) {
            const haystack = [
              a.user.full_name,
              a.user.mobile,
              a.user.user_id,
              a.deactivation_reason || '',
            ]
              .map((v) => normalizeDigitsToAscii(v).toLowerCase())
              .join(' ');
            if (!haystack.includes(searchQ)) return null;
          }

          // Build complete tenure monthly schedule (real DB bills + accrued virtual months)
          const realMappedBills = rawBills.map((b) => {
            const resolved = resolveBillAmounts(b);
            const receipt = b.receipts?.[0] || null;
            const payment = b.payments?.[0] || null;
            let billStatus = b.status;
            if (b.status === 'PAID' || resolved.balanceDue <= 0) {
              billStatus = 'PAID';
            } else if (b.status === 'PARTIALLY_PAID') {
              billStatus = 'PARTIALLY_PAID';
            } else if (b.status === 'OVERDUE' || b.billing_month < curMonthStr || now > new Date(b.due_date)) {
              billStatus = 'OVERDUE';
            } else {
              billStatus = 'PENDING';
            }

            return {
              id: b.id,
              billNumber: b.bill_number,
              billingMonth: b.billing_month,
              billingYear: b.billing_year,
              rentAmount: resolved.rentAmount,
              gstRate: Number(b.gst_rate || RENTAL_GST_RATE),
              gstAmount: resolved.gstAmount,
              adjustmentAmount: Number(b.adjustment_amount || 0),
              totalAmountDue: resolved.totalAmountDue,
              amountPaid: resolved.amountPaid,
              balanceDue: resolved.balanceDue,
              dueDate: b.due_date,
              status: billStatus,
              receiptNumber: receipt?.receipt_number || null,
              paidAt: payment?.verified_at || receipt?.issued_at || payment?.created_at || null,
              paymentMethod: payment?.payment_method || null,
            };
          });

          const coveredMonths = new Set<string>(realMappedBills.map((b) => b.billingMonth));
          const allAssignmentBills: Array<{
            id: string;
            billNumber: string;
            billingMonth: string;
            billingYear: number;
            rentAmount: number;
            gstRate: number;
            gstAmount: number;
            adjustmentAmount: number;
            totalAmountDue: number;
            amountPaid: number;
            balanceDue: number;
            dueDate: Date;
            status: string;
            receiptNumber: string | null;
            paidAt: Date | null;
            paymentMethod: string | null;
          }> = [...realMappedBills];

          const startDt = new Date(a.lease_start_date || a.allotment_date || a.created_at);
          const endDt = !a.is_active
            ? new Date(a.deactivated_at || a.lease_end_date || now)
            : now;

          if (!isNaN(startDt.getTime()) && !isNaN(endDt.getTime())) {
            const startMonthStr = toMonthKey(startDt.getFullYear(), startDt.getMonth() + 1);
            const rawEndMonthStr = !a.is_active
              ? toMonthKey(endDt.getFullYear(), endDt.getMonth() + 1)
              : curMonthStr;
            const endMonthStr = rawEndMonthStr;

            if (startMonthStr <= endMonthStr) {
              const baseRent = Number(a.monthly_rent || property.base_monthly_rent || 0);
              const { gstAmount: virtGst, totalWithGst: virtTotal } = calculateRentWithGst(baseRent);
              const [endYStr, endMStr] = endMonthStr.split('-');
              const targetEndY = Number(endYStr);
              const targetEndM = Number(endMStr);

              let y = startDt.getFullYear();
              let m = startDt.getMonth() + 1;
              let iterCount = 0;

              while ((y < targetEndY || (y === targetEndY && m <= targetEndM)) && iterCount < 240) {
                const mStr = toMonthKey(y, m);
                if (!coveredMonths.has(mStr)) {
                  const dueDt = computeDueDate(y, m, startDt);
                  allAssignmentBills.push({
                    id: `virtual-${a.id}-${mStr}`,
                    billNumber: `DUE-${property.property_number}-${mStr}`,
                    billingMonth: mStr,
                    billingYear: y,
                    rentAmount: baseRent,
                    gstRate: RENTAL_GST_RATE,
                    gstAmount: virtGst,
                    adjustmentAmount: 0,
                    totalAmountDue: virtTotal,
                    amountPaid: 0,
                    balanceDue: virtTotal,
                    dueDate: dueDt,
                    status: mStr < curMonthStr || now > dueDt ? 'OVERDUE' : 'PENDING',
                    receiptNumber: null,
                    paidAt: null,
                    paymentMethod: null,
                  });
                }
                m += 1;
                if (m > 12) {
                  m = 1;
                  y += 1;
                }
                iterCount += 1;
              }
            }
          }

          allAssignmentBills.sort((b1, b2) => b2.billingMonth.localeCompare(b1.billingMonth));

          // Year / Month filter on merged bills & ledger
          let scopedBills = allAssignmentBills.filter((b) => {
            const [bYear, bMonth] = (b.billingMonth || '').split('-');
            if (yearNum !== null && Number(b.billingYear || bYear) !== yearNum) return false;
            if (padMonth !== null && bMonth !== padMonth) return false;
            return true;
          });

          let scopedLedger = rawLedger.filter((l) => {
            const d = new Date(l.created_at);
            if (yearNum !== null && d.getFullYear() !== yearNum) return false;
            if (monthNum !== null && d.getMonth() + 1 !== monthNum) return false;
            return true;
          });

          // Tenure overlap check when Year/Month filter is set
          if (hasYearFilter || hasMonthFilter) {
            const leaseStart = new Date(a.lease_start_date);
            const effectiveEnd = a.deactivated_at
              ? new Date(a.deactivated_at)
              : a.lease_end_date
                ? new Date(a.lease_end_date)
                : new Date();

            let overlapsTenure = false;
            if (periodStart && periodEnd) {
              overlapsTenure = leaseStart <= periodEnd && effectiveEnd >= periodStart;
            } else if (monthNum !== null) {
              // Month-only filter without year: check if month falls in any year of tenure or matches any bill/ledger
              const sY = leaseStart.getFullYear();
              const eY = effectiveEnd.getFullYear();
              for (let y = sY; y <= eY; y++) {
                const mStart = new Date(y, monthNum - 1, 1, 0, 0, 0, 0);
                const mEnd = new Date(y, monthNum, 0, 23, 59, 59, 999);
                if (leaseStart <= mEnd && effectiveEnd >= mStart) {
                  overlapsTenure = true;
                  break;
                }
              }
            }

            if (!overlapsTenure && scopedBills.length === 0 && scopedLedger.length === 0) {
              return null;
            }
          }

          // Ledger payment status filter
          if (ledgerFilter === 'PAID') {
            scopedBills = scopedBills.filter(
              (b) => b.status === 'PAID' || b.balanceDue <= 0
            );
            const hasPaidBills = scopedBills.length > 0;
            if (!hasPaidBills) return null;
          } else if (ledgerFilter === 'DUE') {
            scopedBills = scopedBills.filter(
              (b) => b.status !== 'PAID' && b.balanceDue > 0
            );
            const totalBal = scopedBills.reduce((acc, b) => acc + b.balanceDue, 0);
            if (totalBal <= 0) return null;
          }

          const mappedBills = scopedBills;

          const totalBillsCount = mappedBills.length;
          const paidBillsCount = mappedBills.filter(
            (b) => b.status === 'PAID' || b.balanceDue <= 0
          ).length;
          const pendingBillsCount = totalBillsCount - paidBillsCount;
          const totalRentBilled = mappedBills.reduce((acc, b) => acc + b.rentAmount, 0);
          const totalGstBilled = mappedBills.reduce((acc, b) => acc + b.gstAmount, 0);
          const totalAmountDue = mappedBills.reduce((acc, b) => acc + b.totalAmountDue, 0);
          const totalAmountPaid = mappedBills.reduce((acc, b) => acc + b.amountPaid, 0);
          const totalBalanceDue = mappedBills.reduce((acc, b) => acc + b.balanceDue, 0);

          return {
            assignmentId: a.id,
            isActive: a.is_active,
            monthlyRent: Number(a.monthly_rent),
            allotmentDate: a.allotment_date,
            leaseStartDate: a.lease_start_date,
            leaseEndDate: a.lease_end_date,
            deactivatedAt: a.deactivated_at,
            deactivationReason: a.deactivation_reason || null,
            assignedByName: adminNameMap.get(a.assigned_by) || 'Admin',
            createdAt: a.created_at,
            tenant: {
              id: a.user.id,
              userCode: a.user.user_id,
              fullName: a.user.full_name,
              mobile: a.user.mobile,
              email: a.user.email || null,
              profilePhotoUrl: a.user.profile_photo_url || null,
              permanentAddress: a.user.permanent_address,
              currentAddress: a.user.current_address || null,
              aadhaarMasked: a.user.aadhaar_masked || null,
              panMasked: a.user.pan_masked || null,
              gstNumber: a.user.gst_number || null,
              status: a.user.status,
            },
            financialSummary: {
              totalBillsCount,
              paidBillsCount,
              pendingBillsCount,
              totalRentBilled,
              totalGstBilled,
              totalAmountDue,
              totalAmountPaid,
              totalBalanceDue,
            },
            bills: mappedBills,
            ledgerEntries: scopedLedger.map((l) => ({
              id: l.id,
              entryType: l.entry_type,
              debit: Number(l.debit),
              credit: Number(l.credit),
              runningBalance: Number(l.running_balance),
              description: l.description,
              transactionReference: l.transaction_reference || null,
              createdAt: l.created_at,
            })),
            rentRevisions: rawRevisions.map((r) => ({
              id: r.id,
              previousRent: Number(r.previous_rent),
              newRent: Number(r.new_rent),
              effectiveDate: r.effective_date,
              reason: r.reason,
              createdAt: r.created_at,
            })),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const summary = {
        totalAllottees: filteredAllotments.length,
        activeCount: filteredAllotments.filter((x) => x.isActive).length,
        pastCount: filteredAllotments.filter((x) => !x.isActive).length,
        totalBilled: filteredAllotments.reduce((acc, x) => acc + x.financialSummary.totalAmountDue, 0),
        totalCollected: filteredAllotments.reduce((acc, x) => acc + x.financialSummary.totalAmountPaid, 0),
        totalOutstanding: filteredAllotments.reduce((acc, x) => acc + x.financialSummary.totalBalanceDue, 0),
      };

      return {
        property: {
          id: property.id,
          propertyId: property.property_id,
          propertyName: property.property_name,
          propertyType: property.property_type,
          propertyNumber: property.property_number,
          location: property.location,
          address: property.address,
          dimensionsSqft: property.dimensions_sqft,
          baseMonthlyRent: Number(property.base_monthly_rent),
          status: property.status,
        },
        availableYears,
        summary,
        allotments: filteredAllotments,
      };
    });
  }
}

export const rentalPropertyService = new RentalPropertyService();
