// Gửi quà: xin địa chỉ tải lên, tải tệp, rồi mới tạo quà. Hỏng ở đâu thì dừng ở đó.
async function ask(fetch, url, body) {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(`status ${response.status}`), { code: answer.code ?? 'error', errors: answer.errors });
    return answer;
}

// XMLHttpRequest vì fetch chưa báo được tiến độ tải lên
export function putFile(url, blob, onProgress) {
    return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('PUT', url);
        request.upload.onprogress = event => event.lengthComputable && onProgress(event.loaded / event.total);
        request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`upload ${request.status}`)));
        request.onerror = () => reject(new Error('upload failed'));
        request.send(blob);
    });
}

// Điện thoại có thể báo sai hoặc bỏ trống loại tệp, mà kho chỉ nhận đúng các loại này.
const SONG_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4' };

export async function sendGift({ fields, photo, song }, {
    fetch = globalThis.fetch.bind(globalThis), put = putFile, onProgress = () => {}, origin = globalThis.location?.origin
} = {}) {
    const { id, uploads } = await ask(fetch, '/api/uploads', {
        ...(photo && { photo: { bytes: photo.size } }),
        ...(song && { song: { bytes: song.file.size, ext: song.ext } })
    });

    const files = [photo && [uploads.photo, photo], song && [uploads.song, song.file.slice(0, song.file.size, SONG_TYPES[song.ext])]].filter(Boolean);
    const total = files.reduce((sum, [, blob]) => sum + blob.size, 0);
    let sent = 0;
    for (const [url, blob] of files) {
        await put(url, blob, part => onProgress((sent + part * blob.size) / total));
        sent += blob.size;
    }

    const { key } = await ask(fetch, '/api/gifts', { id, fields, photo: Boolean(photo), song: song?.ext ?? null });
    return { giftUrl: `${origin}/g/${id}`, deleteUrl: `${origin}/xoa/${id}#${key}` };
}
