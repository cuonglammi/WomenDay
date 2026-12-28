import { FIELDS, cleanFields } from './fields.js';
import { checkSong, preparePhoto } from './files.js';
import { sendGift } from './send.js';

const PHOTO_PROBLEMS = {
    type: 'Chọn ảnh JPEG, PNG hoặc WebP.', size: 'Ảnh tối đa 10 MB.', unreadable: 'Không đọc được ảnh này. Chọn ảnh khác.'
};
const SONG_PROBLEMS = {
    type: 'Chọn tệp MP3 hoặc M4A.', size: 'Bài hát tối đa 15 MB.', unreadable: 'Không đọc được bài hát này. Chọn tệp khác.'
};
const SEND_PROBLEMS = {
    limit: 'Hôm nay đã tạo quá nhiều quà từ mạng này. Thử lại vào ngày mai.',
    invalid: 'Ảnh hoặc bài hát không dùng được. Chọn tệp khác.'
};
const names = Object.keys(FIELDS);

export function createMaker(document, { send = sendGift, prepare = preparePhoto, browser = globalThis.navigator } = {}) {
    const window = document.defaultView;
    const $ = id => document.getElementById(id);
    const wide = window.matchMedia('(min-width: 1000px)');
    const frame = $('previewFrame');

    let photo = null; // { blob, url }
    let song = null; // { file, ext, url }
    let photoReady = Promise.resolve();
    let photoTurn = 0;
    let sending = false;
    let deleteLinkAtRisk = false;
    let previewTimer;

    // ---------- Các ô chữ ----------
    function setError(id, text) {
        $(`${id}Error`).textContent = text;
        if (text) $(id).setAttribute('aria-invalid', 'true');
        else $(id).removeAttribute('aria-invalid');
    }

    // Tệp bị từ chối cũng có nút bỏ, để người gửi có thể tiếp tục mà không cần tệp đó
    function setFileError(id, text) {
        setError(id, text);
        $('removePhoto').hidden = !photo && !$('photoError').textContent;
        $('removeSong').hidden = !song && !$('songError').textContent;
        $('status').textContent = '';
    }

    function showFieldErrors(errors) {
        for (const name of names) {
            const code = errors[name];
            setError(name, !code ? '' : code === 'required' ? 'Hãy viết lời chúc.' : `Tối đa ${FIELDS[name].max.toLocaleString('vi-VN')} ký tự.`);
        }
        const first = names.find(name => errors[name]);
        if (first) $(first).focus();
        return Boolean(first);
    }

    const entered = () => cleanFields({
        ...Object.fromEntries(names.map(name => [name, $(name).value])),
        ...(!photo && { caption: '' })
    });

    for (const name of names) {
        $(name).value = FIELDS[name].start;
        $(name).addEventListener('input', () => {
            setError(name, '');
            updatePreviewSoon();
        });
    }

    // ---------- Ảnh ----------
    function setPhoto(blob) {
        if (photo) URL.revokeObjectURL(photo.url);
        photo = blob && { blob, url: URL.createObjectURL(blob) };
        if (photo) $('photoView').src = photo.url;
        else $('photoView').removeAttribute('src');
        $('photoView').hidden = $('captionField').hidden = !photo;
        $('photoLabel').textContent = photo ? 'Đổi ảnh' : 'Chọn ảnh';
        updatePreviewSoon();
    }

    async function takePhoto(file) {
        const turn = ++photoTurn;
        setFileError('photo', '');
        try {
            const blob = await prepare(file);
            if (turn !== photoTurn) return;
            setPhoto(blob);
            setFileError('photo', '');
        } catch (problem) {
            if (turn === photoTurn) setFileError('photo', PHOTO_PROBLEMS[problem.code] ?? PHOTO_PROBLEMS.unreadable);
        }
    }

    $('photo').addEventListener('change', () => {
        const [file] = $('photo').files;
        if (file) photoReady = takePhoto(file);
    });
    $('removePhoto').addEventListener('click', () => {
        photoTurn++;
        $('photo').value = '';
        setPhoto(null);
        setFileError('photo', '');
        $('photo').focus();
    });

    // ---------- Nhạc ----------
    function setSong(file, ext) {
        if (song) URL.revokeObjectURL(song.url);
        song = file && { file, ext, url: URL.createObjectURL(file) };
        if (song) $('songPlayer').src = song.url;
        else $('songPlayer').removeAttribute('src');
        $('songName').textContent = file?.name ?? '';
        $('songView').hidden = !song;
        $('songLabel').textContent = song ? 'Đổi nhạc' : 'Chọn nhạc';
        updatePreviewSoon();
    }

    $('song').addEventListener('change', () => {
        const [file] = $('song').files;
        if (!file) return;
        try {
            setSong(file, checkSong(file).ext);
            setFileError('song', '');
        } catch (problem) {
            setFileError('song', SONG_PROBLEMS[problem.code] ?? SONG_PROBLEMS.unreadable);
        }
    });
    $('removeSong').addEventListener('click', () => {
        $('song').value = '';
        setSong(null);
        setFileError('song', '');
        $('song').focus();
    });

    // ---------- Xem trước: chính trang người nhận, trong một khung ----------
    function previewGift() {
        const { fields } = entered();
        return {
            ...fields,
            message: fields.message || 'Lời chúc của bạn sẽ hiện ở đây.',
            photoUrl: photo?.url ?? null,
            songUrl: song?.url ?? null
        };
    }

    function updatePreview() {
        frame.contentWindow?.postMessage({ type: 'gift', gift: previewGift() }, window.location.origin);
    }

    function updatePreviewSoon() {
        window.clearTimeout(previewTimer);
        previewTimer = window.setTimeout(updatePreview, 300);
    }

    // Mỗi lần nạp lại, khung gấp khăn và dừng nhạc
    const loadPreview = () => { frame.src = `/gift.html?preview&${Date.now()}`; };
    const closePreview = () => { frame.removeAttribute('src'); };

    function onMessage(event) {
        if (event.origin === window.location.origin && event.source === frame.contentWindow && event.data?.type === 'preview-ready') updatePreview();
    }
    window.addEventListener('message', onMessage);

    function fitPreview() {
        if ($('preview').open) $('preview').close();
        if (wide.matches && !$('form').hidden) loadPreview();
        else closePreview();
    }
    wide.addEventListener('change', fitPreview);
    if (wide.matches) loadPreview();

    $('openPreview').addEventListener('click', () => {
        $('songPlayer').pause();
        loadPreview();
        $('preview').showModal();
    });
    $('refold').addEventListener('click', loadPreview);
    $('closePreview').addEventListener('click', () => $('preview').close());
    $('preview').addEventListener('close', closePreview);

    // ---------- Tạo quà ----------
    function setSending(on) {
        sending = on;
        $('fields').disabled = $('create').disabled = $('openPreview').disabled = on;
        $('progress').hidden = !on;
        $('progress').value = 0;
    }

    async function create() {
        setSending(true);
        await photoReady; // ảnh có thể vẫn đang được thu nhỏ
        const { fields, errors } = entered();
        const badFile = [!photo && 'photo', !song && 'song'].find(name => name && $(`${name}Error`).textContent);
        if (Object.keys(errors).length || badFile) {
            setSending(false);
            if (!showFieldErrors(errors)) {
                $(badFile).focus();
                $('status').textContent = $(`${badFile}Error`).textContent;
            }
            return;
        }

        $('status').textContent = 'Đang tạo quà…';
        try {
            showResult(await send({ fields, photo: photo?.blob ?? null, song: song && { file: song.file, ext: song.ext } }, {
                onProgress: value => { $('progress').value = value; }
            }));
        } catch (problem) {
            setSending(false);
            $('create').textContent = 'Thử lại';
            if (problem.errors && showFieldErrors(problem.errors)) $('status').textContent = '';
            else $('status').textContent = SEND_PROBLEMS[problem.code] ?? 'Chưa tạo được liên kết. Nội dung của bạn vẫn còn.';
        }
    }

    $('form').addEventListener('submit', event => {
        event.preventDefault();
        if (!sending) create();
    });

    function showResult({ giftUrl, deleteUrl }) {
        sending = false;
        deleteLinkAtRisk = true;
        $('songPlayer').pause();
        $('form').hidden = true;
        closePreview();
        document.querySelector('.maker').classList.add('done');
        $('result').hidden = false;
        $('giftUrl').value = giftUrl;
        $('deleteUrl').value = deleteUrl;
        $('share').hidden = !browser.share;
        $('giftUrl').focus();
        $('giftUrl').select();
    }

    async function copy(input, button) {
        try {
            await browser.clipboard.writeText(input.value);
            $('copyNote').textContent = '';
            button.textContent = 'Đã sao chép';
            return true;
        } catch {
            input.focus();
            input.select();
            $('copyNote').textContent = 'Nhấn giữ để sao chép.';
            return false;
        }
    }

    $('copyGift').addEventListener('click', () => copy($('giftUrl'), $('copyGift')));
    $('copyDelete').addEventListener('click', async () => {
        if (await copy($('deleteUrl'), $('copyDelete'))) deleteLinkAtRisk = false;
    });
    $('share').addEventListener('click', () => {
        browser.share({ url: $('giftUrl').value })?.catch(() => {}); // người gửi có thể đóng bảng chia sẻ
    });

    function onLeave(event) {
        if (sending || deleteLinkAtRisk) event.preventDefault();
    }
    window.addEventListener('beforeunload', onLeave);

    return {
        previewGift,
        stop() {
            window.clearTimeout(previewTimer);
            window.removeEventListener('message', onMessage);
            window.removeEventListener('beforeunload', onLeave);
        }
    };
}
