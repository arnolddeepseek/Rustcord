import type { AttachmentInput } from "../types";
import { MAX_ATTACHMENT_BYTES } from "./constants";

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read-error"));
    reader.readAsDataURL(file);
  });
}

export async function fileToAttachmentInput(file: File): Promise<AttachmentInput> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error(`too-large:${file.name}`);
  }
  const dataBase64 = await readFileAsDataUrl(file);
  return {
    name: file.name || "file",
    mime: file.type || "",
    dataBase64,
  };
}

export function downloadBlob(content: string, filename: string, mime = "application/json"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
