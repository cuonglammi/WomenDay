// Đường dẫn bài hát, ví dụ './music/music.mp3'. Để trống nếu không có nhạc.
const MUSIC = '';

// ---------- Họa tiết thêu ----------
const SVG_NS = 'http://www.w3.org/2000/svg';
const at = (x, y, angle, r) => {
    const a = angle * Math.PI / 180;
    return `${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}`;
};

// Cánh hoa: sợi chỉ đi từ nhụy ra mép cánh rồi quay lại
function petal(x, y, angle, size) {
    const points = [];
    for (let i = 0; i <= 14; i++) {
        const u = i / 7 - 1;
        const edge = size * (0.62 + 0.38 * Math.cos(u * Math.PI / 2)) * (i % 2 ? 0.95 : 1);
        points.push(at(x, y, angle + u * 31, size * 0.16), at(x, y, angle + u * 31, edge));
    }
    return 'M' + points.join('L');
}

// Lá: sợi chỉ đi chéo qua lại hai bên gân
function leaf(x, y, angle, length) {
    const a = angle * Math.PI / 180;
    const points = [];
    for (let i = 0; i <= 18; i++) {
        const s = i / 18;
        const half = Math.sin(Math.PI * s ** 0.8) * length * 0.2;
        const side = i % 2 ? 1 : -1;
        const along = s * length;
        points.push(`${(x + Math.cos(a) * along - Math.sin(a) * half * side).toFixed(1)} ${(y + Math.sin(a) * along + Math.cos(a) * half * side).toFixed(1)}`);
    }
    return 'M' + points.join('L');
}

const MOTIFS = {
    bloom: { box: '0 0 60 60', blooms: [[30, 30, 27, 'rose']] },
    sprig: {
        box: '0 0 60 60',
        stems: ['M12 54C20 46 26 38 32 26'],
        leaves: [[20, 45, 10, 18], [24, 39, -150, 16]],
        blooms: [[34, 21, 15, 'blue']]
    },
    spray: {
        box: '0 0 200 130',
        stems: ['M8 118C48 112 78 96 98 68C116 44 142 30 178 28', 'M60 105C82 108 104 106 128 96'],
        leaves: [[28, 115, -58, 28], [46, 110, 38, 24], [80, 88, -118, 26], [112, 52, -98, 26], [128, 41, 32, 30], [92, 107, 42, 20], [150, 32, -62, 20]],
        blooms: [[98, 68, 27, 'blue'], [176, 28, 19, 'rose'], [132, 95, 17, 'blue'], [54, 82, 12, 'rose']]
    }
};

function embroider(svg) {
    const motif = MOTIFS[svg.dataset.motif];
    svg.setAttribute('viewBox', motif.box);
    let delay = 0;
    const add = (tag, attributes, wait) => {
        const node = document.createElementNS(SVG_NS, tag);
        for (const name in attributes) node.setAttribute(name, attributes[name]);
        node.style.setProperty('--d', `${delay.toFixed(2)}s`);
        svg.append(node);
        delay += wait;
    };
    const thread = (d, color, wait, width = 1.1) => add('path', { d, class: color, pathLength: 1, 'stroke-width': width.toFixed(2) }, wait);

    (motif.stems || []).forEach(d => thread(d, 't-leaf', 0.25, 1.8));
    (motif.leaves || []).forEach(l => thread(leaf(...l), 't-leaf', 0.08));
    motif.blooms.forEach(([x, y, size, color]) => {
        for (let i = 0; i < 5; i++) thread(petal(x, y, i * 72 - 90, size), `t-${color}`, 0.08, size * 0.052);
        // Lớp chỉ đậm, ngắn hơn, tạo chiều sâu cho cánh
        for (let i = 0; i < 5; i++) thread(petal(x, y, i * 72 - 90, size * 0.58), `t-${color}-deep`, 0.04, size * 0.03);
        for (let i = 0; i < 5; i++) {
            const [cx, cy] = at(x, y, i * 72 - 54, size * 0.12).split(' ');
            add('circle', { cx, cy, r: size * 0.075, class: 'knot' }, 0.02);
        }
    });
}

document.querySelectorAll('[data-motif]').forEach(embroider);

// ---------- Mở khăn, đọc thư, xem ảnh ----------
const cover = document.getElementById('cover');
const cloth = document.getElementById('cloth');
const letter = document.getElementById('letter');
const photo = document.getElementById('photo');
const musicButton = document.getElementById('music');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

cloth.inert = true;
document.body.classList.add('folded');

const sew = section => section.querySelectorAll('.motif').forEach(m => m.classList.add('sewing'));

function show(section, other, focusTarget) {
    other.hidden = true;
    section.hidden = false;
    scrollTo(0, 0);
    sew(section);
    section.querySelector(focusTarget).focus({ preventScroll: true });
}

function finishOpening() {
    cover.remove();
    cloth.inert = false;
    document.body.classList.remove('folded');
    letter.querySelector('h1').focus({ preventScroll: true });
}

cover.addEventListener('click', () => {
    startMusic();
    cover.classList.add('opening');
    setTimeout(() => sew(letter), calm ? 0 : 700);
    setTimeout(finishOpening, calm ? 0 : 1600);
}, { once: true });

document.getElementById('toPhoto').addEventListener('click', () => show(photo, letter, 'figure'));
document.getElementById('toLetter').addEventListener('click', () => show(letter, photo, 'h1'));

// ---------- Nhạc ----------
function startMusic() {
    if (!MUSIC) return;
    const audio = new Audio(MUSIC);
    audio.loop = true;
    audio.volume = 0.6;
    audio.addEventListener('play', () => { musicButton.hidden = false; musicButton.textContent = 'Tắt nhạc'; });
    audio.addEventListener('pause', () => { musicButton.textContent = 'Bật nhạc'; });
    musicButton.addEventListener('click', () => audio.paused ? audio.play() : audio.pause());
    audio.play().catch(error => console.warn('Không phát được nhạc:', error));
}
