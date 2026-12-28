import { embroider } from './embroidery.js';
import { countCharacters } from './fields.js';

const PROBLEMS = { gone: 'Món quà này không còn ở đây.', offline: 'Chưa mở được khăn.' };

export function createHandkerchief(document) {
    const window = document.defaultView;
    const $ = id => document.getElementById(id);
    const field = name => document.querySelector(`[data-field="${name}"]`);
    const [cover, cloth, letter, photo, problem, musicButton] = ['cover', 'cloth', 'letter', 'photo', 'problem', 'music'].map($);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let song = null;
    let opened = false;

    document.querySelectorAll('[data-motif]').forEach(embroider);
    cloth.inert = true;
    document.body.classList.add('folded');

    const sew = section => section.querySelectorAll('.motif').forEach(motif => motif.classList.add('sewing'));

    function focusLetter() {
        (field('heading').hidden ? letter : field('heading')).focus({ preventScroll: true });
    }

    function showLetter() {
        photo.hidden = true;
        letter.hidden = false;
        window.scrollTo(0, 0);
        sew(letter);
    }

    function setSong(url) {
        if ((song?.src ?? null) === url) return;
        song?.audio.pause();
        musicButton.hidden = true;
        song = null;
        if (!url) return;
        const audio = new window.Audio(url);
        audio.loop = true;
        audio.volume = 0.6;
        audio.preload = 'auto';
        audio.addEventListener('play', () => { musicButton.hidden = false; musicButton.textContent = 'Tắt nhạc'; });
        audio.addEventListener('pause', () => { musicButton.textContent = 'Bật nhạc'; });
        song = { src: url, audio };
        if (opened) play();
    }

    function play() {
        const audio = song?.audio;
        audio?.play().catch(error => {
            // AbortError: người nhận tắt nhạc, hoặc nhạc được thay, khi bài hát còn đang tải
            if (error.name === 'AbortError' || audio !== song?.audio) return;
            // NotAllowedError: ứng dụng chặn tiếng, chạm thêm lần nữa thường sẽ phát được
            musicButton.hidden = error.name !== 'NotAllowedError';
            musicButton.textContent = 'Bật nhạc';
            console.warn('Không phát được nhạc:', error);
        });
    }

    function setGift(gift) {
        problem.hidden = true;
        if (!opened) cover.hidden = false;
        if (photo.hidden) letter.hidden = false;

        for (const name of ['to', 'occasion', 'heading', 'message', 'signature', 'caption']) {
            const place = field(name);
            if (!place) continue; // chữ trên khăn gấp không còn sau khi mở
            place.textContent = gift[name];
            place.hidden = !gift[name];
        }
        const longest = Math.max(countCharacters(gift.to), countCharacters(gift.occasion));
        document.querySelector('.dedication')?.style.setProperty('--fit', Math.min(1, 8 / longest));

        const picture = $('picture');
        if (gift.photoUrl) {
            if (picture.src !== gift.photoUrl) picture.src = gift.photoUrl;
        } else {
            picture.removeAttribute('src');
            if (!photo.hidden) showLetter();
        }
        $('toPhoto').hidden = !gift.photoUrl;
        setSong(gift.songUrl);

        const name = [gift.to, gift.occasion].filter(Boolean).join(', ');
        cover.setAttribute('aria-label', name ? `${name}. Mở khăn` : 'Mở khăn');
        cover.disabled = false;
        if ($('hint')) $('hint').textContent = 'Chạm để mở khăn';
    }

    function showProblem(kind, retry) {
        cover.hidden = true;
        letter.hidden = true;
        problem.hidden = false;
        cloth.inert = false;
        $('problemText').textContent = PROBLEMS[kind];
        $('retry').hidden = !retry;
        $('retry').onclick = () => {
            cloth.inert = true;
            retry();
        };
    }

    function finishOpening() {
        cover.remove();
        cloth.inert = false;
        document.body.classList.remove('folded');
        focusLetter();
    }

    cover.addEventListener('click', () => {
        opened = true;
        play(); // phải gọi ngay trong lần chạm, nếu không điện thoại sẽ chặn tiếng
        cover.classList.add('opening');
        window.setTimeout(() => sew(letter), calm ? 0 : 700);
        window.setTimeout(finishOpening, calm ? 0 : 1600);
    }, { once: true });

    $('toPhoto').addEventListener('click', () => {
        letter.hidden = true;
        photo.hidden = false;
        window.scrollTo(0, 0);
        sew(photo);
        photo.querySelector('figure').focus({ preventScroll: true });
    });
    $('toLetter').addEventListener('click', () => { showLetter(); focusLetter(); });
    musicButton.addEventListener('click', () => (song.audio.paused ? play() : song.audio.pause()));

    return { setGift, showProblem };
}

export async function start({ document = globalThis.document, location = globalThis.location, fetch = globalThis.fetch.bind(globalThis) } = {}) {
    const cloth = createHandkerchief(document);
    const window = document.defaultView;

    if (new URLSearchParams(location.search).has('preview')) {
        window.addEventListener('message', event => {
            if (event.origin === location.origin && event.data?.type === 'gift') cloth.setGift(event.data.gift);
        });
        window.parent.postMessage({ type: 'preview-ready' }, location.origin);
        return;
    }

    const id = location.pathname.split('/').pop();
    async function load() {
        try {
            const response = await fetch(`/api/gifts/${id}`);
            if (response.status === 404) return cloth.showProblem('gone');
            if (!response.ok) throw new Error(`status ${response.status}`);
            cloth.setGift(await response.json());
        } catch {
            cloth.showProblem('offline', load);
        }
    }
    await load();
}
