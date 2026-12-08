/**
 * Копирование текста в буфер обмена из renderer.
 * navigator.clipboard — основной путь (Electron: secure context и в dev,
 * и в file://-упаковке); fallback — execCommand('copy') через временный
 * textarea. Возвращает false, если скопировать не удалось.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // пробуем fallback ниже
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
