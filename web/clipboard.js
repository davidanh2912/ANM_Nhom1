// Do not keep the copied string in the timer closure.
let timer,
  pending,
  sequence = 0;
const fingerprint = async (value) =>
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  ).join(".");
function cancel() {
  sequence++;
  clearTimeout(timer);
  pending = null;
}
document.addEventListener("copy", cancel);
document.addEventListener("cut", cancel);
window.addEventListener("focus", () => {
  if (pending?.due <= Date.now()) clearClipboard();
});
export async function clearClipboard() {
  if (!pending || !document.hasFocus()) return;
  const { id, hash, notify } = pending;
  try {
    const text = await navigator.clipboard.readText();
    if ((await fingerprint(text)) !== hash) {
      if (id === sequence) cancel();
      return;
    }
    if (id === sequence) {
      await navigator.clipboard.writeText("");
      cancel();
      notify("Đã xóa nội dung sao chép.");
    }
  } catch {
    if (id === sequence) {
      cancel();
      notify("Trình duyệt chặn tự xóa. Hãy xóa bộ nhớ tạm thủ công.");
    }
  }
}
export async function copyText(text, notify) {
  cancel();
  const id = sequence;
  try {
    await navigator.clipboard.writeText(text);
    const hash = await fingerprint(text);
    if (id !== sequence) return false;
    pending = { id, hash, notify, due: Date.now() + 30000 };
    timer = setTimeout(clearClipboard, 30000);
    notify("Đã sao chép. Sẽ thử tự xóa sau 30 giây nếu được cấp quyền.");
    return true;
  } catch {
    notify("Trình duyệt chưa cho phép sao chép.");
    return false;
  }
}
