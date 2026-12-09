export interface AttachedImage {
  file: File;
  previewUrl: string;
  data: string;
  mime_type: string;
  isCompressing?: boolean;
  compressedSize?: number;
}

export interface AttachedAudio {
  blob: Blob;
  previewUrl: string;
  data: string;
  mime_type: string;
  duration: number;
}

export function getLocalDateString(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getLocalTimeString(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatAudioTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function padTime(t?: string | null): string | null {
  if (!t) return null;
  const match = t.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export function cleanDate(d?: string | null): string {
  return d ? (d.includes('T') ? d.split('T')[0] : d) : '';
}

export function formatDateDisplay(
  dueDate: string | null,
  startTime: string | null,
  startDate?: string | null,
  isEn?: boolean
): string {
  const targetDate = dueDate || startDate;
  const todayStr = getLocalDateString();
  const tmr = new Date();
  tmr.setDate(tmr.getDate() + 1);
  const tomorrowStr = getLocalDateString(tmr);

  let label = '';
  if (targetDate) {
    if (targetDate === todayStr) {
      label = isEn ? 'Today' : 'Hôm nay';
    } else if (targetDate === tomorrowStr) {
      label = isEn ? 'Tomorrow' : 'Ngày mai';
    } else {
      const parts = targetDate.split('-');
      if (parts.length === 3) {
        label = isEn ? `${parts[1]}/${parts[2]}` : `${parts[2]}/${parts[1]}`;
      } else {
        label = targetDate;
      }
    }
  }

  if (startTime) {
    if (label) {
      label += isEn ? ` at ${startTime}` : ` lúc ${startTime}`;
    } else {
      label = isEn ? `At ${startTime}` : `Lúc ${startTime}`;
    }
  }

  return label;
}

/**
 * Compresses images with Canvas to reduce upload size.
 */
export function compressImage(
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<{ data: string; mime_type: string; compressedSize: number }> {
  return new Promise((resolve) => {
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          data: reader.result as string,
          mime_type: file.type,
          compressedSize: file.size,
        });
      };
      reader.onerror = () => {
        resolve({ data: '', mime_type: file.type, compressedSize: file.size });
      };
      reader.readAsDataURL(file);
      return;
    }

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        const reader = new FileReader();
        reader.onload = () => {
          resolve({
            data: reader.result as string,
            mime_type: file.type || 'image/jpeg',
            compressedSize: file.size,
          });
        };
        reader.readAsDataURL(file);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      let mimeType = 'image/webp';
      let compressedDataUrl = canvas.toDataURL(mimeType, quality);
      if (!compressedDataUrl.startsWith('data:image/webp')) {
        mimeType = 'image/jpeg';
        compressedDataUrl = canvas.toDataURL(mimeType, quality);
      }
      const base64Part = compressedDataUrl.split(',')[1] || '';
      const approxBytes = Math.round(base64Part.length * 0.75);

      resolve({
        data: compressedDataUrl,
        mime_type: mimeType,
        compressedSize: approxBytes > 0 ? approxBytes : file.size,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          data: reader.result as string,
          mime_type: file.type || 'image/jpeg',
          compressedSize: file.size,
        });
      };
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
}
