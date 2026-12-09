/**
 * Cloudinary-backed file storage.
 */
import { config } from './env.js';
import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';

export interface UploadResult {
  url: string;
  publicId: string;
  bytes: number;
  format: string;
}

export class StorageService {
  async uploadFile(
    fileBuffer: Buffer | string,
    folder: string,
    fileName: string,
    mimeType: string = 'image/jpeg'
  ): Promise<UploadResult> {
    const buffer = typeof fileBuffer === 'string' ? Buffer.from(fileBuffer) : fileBuffer;
    const extension = mimeType === 'application/pdf' ? 'pdf' : mimeType.split('/')[1] || 'jpg';
    const publicId = `${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${randomUUID()}`;

    if (config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret) {
      cloudinary.config({ cloud_name: config.cloudinary.cloudName, api_key: config.cloudinary.apiKey, api_secret: config.cloudinary.apiSecret, secure: true });
      const uploaded = await new Promise<any>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: `belzo/${folder}`, public_id: publicId, resource_type: mimeType === 'application/pdf' ? 'raw' : 'image' },
          (error, result) => error ? reject(error) : resolve(result),
        );
        stream.end(buffer);
      });
      return { url: uploaded.secure_url || uploaded.url, publicId: uploaded.public_id, bytes: buffer.byteLength, format: extension };
    }

    throw Object.assign(new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'), { status: 503, code: 'CLOUDINARY_NOT_CONFIGURED' });
  }

  async deleteFile(publicId: string): Promise<boolean> {
    console.log(`[Storage] Deleting file ${publicId}`);
    return true;
  }
}

export const storage = new StorageService();
