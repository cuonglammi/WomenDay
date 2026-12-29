import { PHOTO_MAX, SONG_MAX } from './fields.js';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export class FileProblem extends Error {
    constructor(code) {
        super(code);
        this.code = code; // 'type' | 'size' | 'unreadable'
    }
}

export function fitWithin(width, height, max = 2000) {
    const scale = Math.min(1, max / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// Luôn vẽ lại ảnh, kể cả ảnh nhỏ: nhờ vậy vị trí chụp và dữ liệu ẩn khác bị bỏ đi.
export async function preparePhoto(file) {
    if (!PHOTO_TYPES.includes(file.type)) throw new FileProblem('type');
    if (file.size > PHOTO_MAX) throw new FileProblem('size');
    try {
        const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const { width, height } = fitWithin(image.width, image.height);
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const context = canvas.getContext('2d');
        context.fillStyle = '#F7F9FA';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        image.close();
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
        if (!blob) throw new Error('empty');
        return blob;
    } catch {
        throw new FileProblem('unreadable');
    }
}

// Một số điện thoại không cho biết đúng loại tệp, nên xét theo tên. Máy chủ kiểm tra lại nội dung.
export function checkSong(file) {
    const ext = file.name.toLowerCase().match(/\.(mp3|m4a)$/)?.[1];
    if (!ext) throw new FileProblem('type');
    if (file.size > SONG_MAX) throw new FileProblem('size');
    if (!file.size) throw new FileProblem('unreadable');
    return { ext };
}
