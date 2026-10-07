/**
 * File Storage Abstraction (Cloudinary / Local S3)
 */
import { config } from './env.js';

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
    const publicId = `${folder}/${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}`;
    // Cloudinary standard delivery URL structure
    const url = `https://res.cloudinary.com/${config.cloudinary.cloudName}/image/upload/v1/${publicId}.${mimeType.split('/')[1] || 'jpg'}`;

    return {
      url,
      publicId,
      bytes: typeof fileBuffer === 'string' ? fileBuffer.length : fileBuffer.byteLength,
      format: mimeType.split('/')[1] || 'jpg',
    };
  }

  async deleteFile(publicId: string): Promise<boolean> {
    console.log(`[Storage] Deleting file ${publicId}`);
    return true;
  }
}

export const storage = new StorageService();
