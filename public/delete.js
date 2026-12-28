// Khóa xóa nằm sau dấu # nên trình duyệt không gửi nó đi khi mở trang.
export function startDelete({
    document = globalThis.document, location = globalThis.location, fetch = globalThis.fetch.bind(globalThis)
} = {}) {
    const title = document.getElementById('title');
    const note = document.getElementById('note');
    const button = document.getElementById('remove');
    const id = location.pathname.split('/').pop();
    const key = location.hash.slice(1);

    function finish(text) {
        title.textContent = text;
        note.textContent = '';
        button.hidden = true;
    }

    if (!/^[A-Za-z0-9_-]{22}$/.test(key)) {
        finish('Liên kết xóa chưa đầy đủ. Hãy sao chép lại toàn bộ liên kết.');
        return;
    }

    button.addEventListener('click', async () => {
        button.disabled = true;
        note.textContent = '';
        try {
            const response = await fetch(`/api/gifts/${id}`, { method: 'DELETE', headers: { 'X-Gift-Key': key } });
            if (!response.ok && response.status !== 404) throw new Error(`status ${response.status}`);
            finish(response.ok ? 'Đã xóa quà. Liên kết không còn mở được.' : 'Không tìm thấy quà. Nếu quà vẫn mở được, hãy sao chép lại toàn bộ liên kết xóa.');
            title.focus();
        } catch {
            note.textContent = 'Chưa xóa được. Quà vẫn còn.';
            button.textContent = 'Thử lại';
            button.disabled = false;
        }
    });
}
