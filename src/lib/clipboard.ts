import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./api";

/**
 * Чтение текста из буфера обмена.
 * В Tauri используется нативный плагин, чтобы WebView2 не показывал
 * системный запрос разрешения на чтение буфера.
 */
export async function readClipboardText(): Promise<string | null> {
  if (isTauri()) {
    try {
      return await invoke<string>("plugin:clipboard-manager|read_text");
    } catch {
      return null;
    }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    // Доступ к буферу запрещён — вызывающий код покажет ошибку.
  }
  return null;
}

/** Копирование текста в буфер обмена с запасным вариантом для WebView. */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (isTauri()) {
    try {
      await invoke<void>("plugin:clipboard-manager|write_text", { text });
      return true;
    } catch {
      // Переходим к запасному способу ниже.
    }
  }
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Переходим к запасному способу ниже.
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
