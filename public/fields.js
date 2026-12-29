// Giới hạn và nội dung có sẵn cho từng ô. Trang và máy chủ cùng dùng tệp này.
const MB = 1024 * 1024;

export const PHOTO_MAX = 10 * MB;
export const SONG_MAX = 15 * MB;

export const FIELDS = {
    to: { max: 20, start: 'Gửi em' },
    occasion: { max: 12, start: '20/10' },
    heading: { max: 80, start: 'Chúc mừng Ngày Phụ nữ Việt Nam!' },
    message: { max: 1500, start: '' },
    signature: { max: 80, start: 'Với tất cả tình yêu thương ❤️' },
    caption: { max: 120, start: 'Món quà đặc biệt dành tặng người phụ nữ tuyệt vời nhất! 🌹' }
};

export const countCharacters = text => [...text.normalize('NFC')].length;

export function cleanFields(input) {
    const fields = {};
    const errors = {};
    for (const [name, { max }] of Object.entries(FIELDS)) {
        const value = input?.[name];
        fields[name] = typeof value === 'string'
            ? value.normalize('NFC').replace(/\r\n?/g, '\n').trim()
            : '';
        if (countCharacters(fields[name]) > max) errors[name] = 'too-long';
    }
    if (!fields.message) errors.message = 'required';
    return { fields, errors };
}
