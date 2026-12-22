import express from 'express';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import sharp from 'sharp';
import { authenticateToken } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimiter.js';
import { uploadToCloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const router = express.Router();
const uploadDir = process.env.UPLOAD_DIR || './uploads';

router.post('/upload', authenticateToken, uploadLimiter, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    let fileBuffer = req.file.buffer;
    let finalMimeType = req.file.mimetype;
    let fileUrl = '';
    let thumbnailUrl = '';
    let type = 'file';

    if (req.file.mimetype.startsWith('image/')) type = 'image';
    else if (req.file.mimetype.startsWith('video/')) type = 'video';
    else if (req.file.mimetype.startsWith('audio/')) type = req.body.isVoiceNote === 'true' ? 'voice' : 'audio';

    // Check user preference or request flag:
    // quality: 'compressed' (default) vs 'original' (keeps original MB and full dimensions)
    const sendAsOriginal =
      req.body.quality === 'original' ||
      req.user?.settings?.mediaUploadQuality === 'original' ||
      req.body.asDocument === 'true';

    // 1. Automatic Image Compression (Auto-reduce MB size if not explicitly requested as original)
    if (type === 'image' && !sendAsOriginal) {
      try {
        // Resize down to max 1920x1080 and convert to high-efficiency webp/jpeg with 80% quality
        const compressed = await sharp(fileBuffer)
          .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80, effort: 4 })
          .toBuffer();

        // Only use compressed buffer if it actually reduced the size
        if (compressed.length < fileBuffer.length) {
          fileBuffer = compressed;
          finalMimeType = 'image/webp';
        }
      } catch (err) {
        console.warn('[Sharp Image Compression Error]', err.message);
      }
    }

    // 2. Upload to Cloudinary if credentials are configured
    if (isCloudinaryConfigured()) {
      let resource_type = 'auto';
      if (type === 'image') resource_type = 'image';
      else if (type === 'video' || type === 'audio' || type === 'voice') resource_type = 'video';
      else resource_type = 'raw';

      const uploadOptions = {
        resource_type,
        folder: `chatapp/${type}s`,
      };

      // If user selected compressed for videos, allow Cloudinary auto-optimization
      if (type === 'video' && !sendAsOriginal) {
        uploadOptions.quality = 'auto:eco';
      }

      const uploadResult = await uploadToCloudinary(fileBuffer, uploadOptions);

      fileUrl = uploadResult.secure_url;

      // Auto-generate thumbnails
      if (type === 'image') {
        thumbnailUrl = uploadResult.secure_url.replace('/upload/', '/upload/c_thumb,w_300,g_face/');
      } else if (type === 'video') {
        thumbnailUrl = uploadResult.secure_url.replace(/\.[^/.]+$/, '.jpg');
      }
    } else {
      // Fallback to local disk storage
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const ext =
        finalMimeType === 'image/webp'
          ? '.webp'
          : path.extname(req.file.originalname) || (type === 'image' ? '.jpg' : '.bin');
      const filename = `${uuidv4()}${ext}`;
      const fullPath = path.join(uploadDir, filename);

      await fs.promises.writeFile(fullPath, fileBuffer);
      fileUrl = `/uploads/${filename}`;
    }

    res.status(200).json({
      success: true,
      file: {
        url: fileUrl,
        thumbnailUrl: thumbnailUrl || fileUrl,
        fileName: req.file.originalname,
        fileSize: fileBuffer.length,
        originalSize: req.file.size,
        mimeType: finalMimeType,
        type, // Image, video, etc. (NEVER downgraded to doc unless requested as document)
        isOriginalQuality: sendAsOriginal,
      },
    });
  } catch (error) {
    console.error('[Upload Error]', error);
    next(error);
  }
});

export default router;
