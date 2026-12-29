/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { checkSong, fitWithin, preparePhoto } from '../public/files.js';
import { PHOTO_MAX, SONG_MAX } from '../public/fields.js';

const file = (name, { type = '', size = 1 } = {}) => {
    const made = new File(['x'], name, { type });
    Object.defineProperty(made, 'size', { value: size });
    return made;
};
const problem = code => expect.objectContaining({ code });

test('photos shrink to 2000 on the long side and never grow', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1179, 2062)).toEqual({ width: 1144, height: 2000 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(9000, 2)).toEqual({ width: 2000, height: 1 });
});

test('songs go by file name, whatever type the phone reports', () => {
    expect(checkSong(file('Bài hát.MP3'))).toEqual({ ext: 'mp3' });
    expect(checkSong(file('a.m4a', { type: 'audio/x-m4a' }))).toEqual({ ext: 'm4a' });
    expect(checkSong(file('a.b.mp3', { type: 'application/octet-stream', size: SONG_MAX }))).toEqual({ ext: 'mp3' });
});

test('songs that cannot be used', () => {
    expect(() => checkSong(file('a.wav', { type: 'audio/wav' }))).toThrow(problem('type'));
    expect(() => checkSong(file('a.mp3', { size: SONG_MAX + 1 }))).toThrow(problem('size'));
    expect(() => checkSong(file('a.mp3', { size: 0 }))).toThrow(problem('unreadable'));
});

describe('photos', () => {
    const jpeg = new Blob(['jpeg'], { type: 'image/jpeg' });
    let context;
    beforeEach(() => {
        context = { fillRect: jest.fn(), drawImage: jest.fn() };
        globalThis.createImageBitmap = jest.fn(async () => ({ width: 800, height: 600, close() {} }));
        jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
        jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(type === 'image/jpeg' ? jpeg : null));
    });
    afterEach(() => { jest.restoreAllMocks(); delete globalThis.createImageBitmap; });

    test('even a small JPEG is redrawn, upright, which drops hidden data', async () => {
        const photo = file('a.jpg', { type: 'image/jpeg' });
        expect(await preparePhoto(photo)).toBe(jpeg);
        expect(createImageBitmap).toHaveBeenCalledWith(photo, { imageOrientation: 'from-image' });
        expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 800, 600);
    });

    test('photos that cannot be used', async () => {
        await expect(preparePhoto(file('a.gif', { type: 'image/gif' }))).rejects.toEqual(problem('type'));
        await expect(preparePhoto(file('a.png', { type: 'image/png', size: PHOTO_MAX + 1 }))).rejects.toEqual(problem('size'));
        createImageBitmap.mockRejectedValue(new Error('broken'));
        await expect(preparePhoto(file('a.webp', { type: 'image/webp' }))).rejects.toEqual(problem('unreadable'));
    });
});
