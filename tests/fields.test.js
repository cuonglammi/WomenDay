import { FIELDS, PHOTO_MAX, SONG_MAX, cleanFields, countCharacters } from '../public/fields.js';

test('starting values match the design', () => {
    expect(FIELDS.to).toEqual({ max: 20, start: 'Gửi em' });
    expect(FIELDS.occasion).toEqual({ max: 12, start: '20/10' });
    expect(FIELDS.heading).toEqual({ max: 80, start: 'Chúc mừng Ngày Phụ nữ Việt Nam!' });
    expect(FIELDS.message).toEqual({ max: 1500, start: '' });
    expect(FIELDS.signature).toEqual({ max: 80, start: 'Với tất cả tình yêu thương ❤️' });
    expect(FIELDS.caption).toEqual({ max: 120, start: 'Món quà đặc biệt dành tặng người phụ nữ tuyệt vời nhất! 🌹' });
    expect([PHOTO_MAX, SONG_MAX]).toEqual([10485760, 15728640]);
});

test('message is required, spaces do not count', () => {
    expect(cleanFields({ message: '  \n ' }).errors).toEqual({ message: 'required' });
});

test('limit is inclusive', () => {
    expect(cleanFields({ message: 'a'.repeat(1500) }).errors).toEqual({});
    expect(cleanFields({ message: 'a'.repeat(1501) }).errors).toEqual({ message: 'too-long' });
});

test('decomposed Vietnamese is counted and stored composed', () => {
    const { fields, errors } = cleanFields({ message: 'ế'.repeat(1500).normalize('NFD') });
    expect(errors).toEqual({});
    expect(fields.message).toBe('ế'.repeat(1500).normalize('NFC'));
});

test('an emoji outside the basic range counts once', () => expect(countCharacters('💕')).toBe(1));

test('line breaks are kept, as \\n', () => {
    expect(cleanFields({ message: 'a\r\n\r\nb' }).fields.message).toBe('a\n\nb');
});

test('non-text values become empty and unknown keys are dropped', () => {
    const { fields } = cleanFields({ message: 'a', to: 5, admin: 'x' });
    expect(fields.to).toBe('');
    expect(fields).not.toHaveProperty('admin');
    expect(cleanFields(null).errors).toEqual({ message: 'required' });
});
