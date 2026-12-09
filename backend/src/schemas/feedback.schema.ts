import { z } from 'zod';

const imageBytes = z.union([
  z.string().min(4).max(4_000_000).base64().transform(content => Buffer.from(content, 'base64')),
  z.instanceof(Buffer),
]);

const imageSchema = z.object({
  type: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  content: imageBytes,
}).refine(({ type, content: bytes }) => {
  if (bytes.length > 3_000_000) return false;
  if (type === 'image/png') {
    return bytes.length >= 45 && bytes.subarray(0, 16).toString('hex') === '89504e470d0a1a0a0000000d49484452'
      && bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082';
  }
  if (type === 'image/jpeg') {
    return bytes.length > 5 && bytes.subarray(0, 3).toString('hex') === 'ffd8ff' && bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
  }
  return bytes.length > 20 && bytes.toString('latin1', 0, 4) === 'RIFF'
    && bytes.readUInt32LE(4) === bytes.length - 8 && bytes.toString('latin1', 8, 12) === 'WEBP'
    && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('latin1', 12, 16));
}, 'Invalid image');

export const feedbackSchema = z.object({
  submissionId: z.uuid().optional(),
  category: z.enum(['bug', 'feature', 'question', 'other']).default('other'),
  images: z.array(imageSchema).max(3).optional(),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(100),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(3000),
  current_route: z.string().max(200).optional(),
  language: z.enum(['vi', 'en']).optional(),
});

export type FeedbackInput = z.infer<typeof feedbackSchema>;
