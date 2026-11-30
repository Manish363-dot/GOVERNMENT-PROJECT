// @ts-ignore
import multer from 'multer';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import path from 'path';
import { Request, Response, NextFunction } from 'express';

// AWS S3 Client setup
const s3 = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const allowedTypes = [
  'image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence', 'image/avif', 'image/tiff',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/3gpp', 'video/mpeg',
  'application/pdf',
  'application/msword', // doc
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
  'application/vnd.ms-excel', // xls
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // xlsx
  'application/vnd.ms-powerpoint', // ppt
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
  'application/zip', 'application/x-zip-compressed'
];

const mediaFileFilter = (req: any, file: any, cb: any) => {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isImageOrVideo = mime.startsWith('image/') || mime.startsWith('video/') || /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif|mp4|mov|webm|m4v|3gp)$/i.test(ext);

  if (allowedTypes.includes(mime) || isImageOrVideo) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images, videos, documents, and zips are allowed.'));
  }
};

const complaintAllowedMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
  'application/pdf'
];

const complaintFileFilter = (req: any, file: any, cb: any) => {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isAllowedImage = mime.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(ext);

  if (complaintAllowedMimeTypes.includes(mime) || isAllowedImage || mime === 'application/pdf' || ext === '.pdf') {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, PNG, WEBP, and PDF files are allowed for complaints.'));
  }
};

/**
 * Upload helper that receives file into memory, automatically converts & compresses images
 * to modern WebP (saving up to 80-90% bandwidth), sets long-term caching headers,
 * and uploads to AWS S3.
 */
export const rentalDocAllowedMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
  'application/pdf',
];

const rentalDocFileFilter = (req: any, file: any, cb: any) => {
  if (rentalDocAllowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF, JPG, PNG, and WEBP documents are allowed.'));
  }
};

const profilePhotoFileFilter = (req: any, file: any, cb: any) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Profile picture must be an image (JPG, PNG, WEBP).'));
  }
};

const noticeAttachmentFileFilter = (_req: any, file: any, cb: any) => {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  // Explicitly block SVG/HTML/XML vector files to prevent Stored XSS on S3
  if (mime === 'image/svg+xml' || /\.(svg|svgz|html?|xhtml|xml|js|mjs)$/i.test(ext)) {
    return cb(new Error('SVG and active script/markup files are not allowed for security reasons.'));
  }
  const isPdf = mime === 'application/pdf' || ext === '.pdf';
  const isSafeRasterImage =
    mime.startsWith('image/') &&
    /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif|jfif)$/i.test(ext);

  if (isPdf || isSafeRasterImage) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF or standard image files (JPG, PNG, WEBP) are allowed for notices.'));
  }
};

/**
 * Upload helper that receives file into memory, automatically converts & compresses images
 * to modern WebP (saving up to 80-90% bandwidth), sets long-term caching headers,
 * and uploads to AWS S3.
 */
function createOptimizedS3Uploader(
  folder: string,
  fileFilter: any,
  maxSizeBytes: number
) {
  const memoryMulter = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: { fileSize: maxSizeBytes },
  });

  const processAndUploadFile = async (file: any, targetFolder: string, fieldName?: string) => {
    if (!file || !file.buffer) return;

    const bucket = process.env.AWS_S3_BUCKET_NAME || 'zila-panchayat-images';
    const region = process.env.AWS_REGION || 'ap-south-1';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);

    let uploadBuffer: Buffer = file.buffer;
    let contentType: string = file.mimetype;
    let ext: string = path.extname(file.originalname);

    // Block SVG uploads globally in S3 uploader to eliminate Stored XSS
    if (
      (file.mimetype && file.mimetype.toLowerCase() === 'image/svg+xml') ||
      /\.svgz?$/i.test(file.originalname || '')
    ) {
      throw new Error('SVG files are not permitted for security reasons.');
    }

    // Verify authentic %PDF- magic header for PDF uploads in Rental modules
    const isPdfUpload =
      (file.mimetype && file.mimetype.toLowerCase() === 'application/pdf') ||
      /\.pdf$/i.test(file.originalname || '');
    if (isPdfUpload && targetFolder.startsWith('rental/')) {
      const magicHeader = file.buffer.subarray(0, 5).toString('ascii');
      if (magicHeader !== '%PDF-') {
        throw new Error('अमान्य PDF फ़ाइल। कृपया वास्तविक PDF दस्तावेज़ ही अपलोड करें। (Invalid PDF file signature.)');
      }
      contentType = 'application/pdf';
      ext = '.pdf';
    }

    const isIcon = /\.ico$/i.test(file.originalname || '');
    const isImage =
      !isIcon &&
      !isPdfUpload &&
      ((file.mimetype && file.mimetype.startsWith('image/')) ||
        /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif|jfif)$/i.test(file.originalname) ||
        fieldName === 'profile_photo' ||
        fieldName === 'shop_photo' ||
        fieldName === 'shop_photos');

    if (isImage) {
      try {
        uploadBuffer = await sharp(file.buffer)
          .rotate() // Automatically orient image according to EXIF metadata
          .resize({
            width: 1920,
            height: 1920,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 85, effort: 4 })
          .toBuffer();

        contentType = 'image/webp';
        ext = '.webp';

        // Update originalname so database records reflect .webp filename
        const baseName = path.basename(file.originalname, path.extname(file.originalname)).replace(/\.[^/.]+$/, '');
        file.originalname = `${baseName}.webp`;
      } catch (sharpErr) {
        if (fieldName === 'profile_photo' || fieldName === 'shop_photo' || fieldName === 'shop_photos') {
          console.error('[Sharp] Mandatory WebP conversion failed for photo:', sharpErr);
          throw new Error('इमेज को WebP में प्रोसेस करने में त्रुटि हुई। कृपया मान्य इमेज फ़ाइल चुनें।');
        }
        console.warn('[Sharp] Could not convert image to WebP, uploading original buffer:', sharpErr);
        uploadBuffer = file.buffer;
      }
    }

    const key = `${targetFolder}/${uniqueSuffix}${ext}`;

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: uploadBuffer,
        ContentType: contentType,
        CacheControl: targetFolder.startsWith('rental/documents') ? 'private, no-cache' : 'public, max-age=31536000, immutable',
      })
    );

    file.location = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
    file.key = key;
    file.size = uploadBuffer.length;
    file.mimetype = contentType;
  };

  return {
    single: (fieldName: string) => [
      memoryMulter.single(fieldName),
      async (req: Request, res: Response, next: NextFunction) => {
        try {
          const file = (req as any).file;
          if (file) {
            await processAndUploadFile(file, folder, fieldName);
          }
          next();
        } catch (uploadErr) {
          console.error('[S3 Upload] Failed to upload file to S3:', uploadErr);
          next(uploadErr);
        }
      },
    ],
    fields: (fieldsConfig: { name: string; maxCount: number }[]) => [
      memoryMulter.fields(fieldsConfig),
      async (req: Request, res: Response, next: NextFunction) => {
        try {
          const files = (req as any).files;
          if (files) {
            for (const fieldName of Object.keys(files)) {
              for (const file of files[fieldName]) {
                const subFolder =
                  fieldName === 'profile_photo'
                    ? 'rental/profiles'
                    : fieldName === 'shop_photo' || fieldName === 'shop_photos'
                    ? 'rental/shops'
                    : folder;
                await processAndUploadFile(file, subFolder, fieldName);
              }
            }
          }
          next();
        } catch (uploadErr) {
          console.error('[S3 Upload] Failed to upload files to S3:', uploadErr);
          next(uploadErr);
        }
      },
    ],
  };
}

// ── SWM Uploaders ─────────────────────────────────────────────────────────────
export const uploadMedia = createOptimizedS3Uploader('media', mediaFileFilter, 50 * 1024 * 1024);
export const uploadComplaintAttachment = createOptimizedS3Uploader('complaints', complaintFileFilter, 10 * 1024 * 1024);

// ── Rental Management Uploaders (S3) ──────────────────────────────────────────
export const uploadRentalProfilePhoto = createOptimizedS3Uploader('rental/profiles', profilePhotoFileFilter, 5 * 1024 * 1024);
export const uploadRentalShopPhotos = createOptimizedS3Uploader('rental/shops', profilePhotoFileFilter, 10 * 1024 * 1024);
export const uploadRentalDocument = createOptimizedS3Uploader('rental/documents', rentalDocFileFilter, 15 * 1024 * 1024);
export const uploadRentalRegistrationDocs = createOptimizedS3Uploader('rental/documents', rentalDocFileFilter, 20 * 1024 * 1024);
export const uploadRentalNoticeAttachment = createOptimizedS3Uploader('rental/notices', noticeAttachmentFileFilter, 15 * 1024 * 1024);
