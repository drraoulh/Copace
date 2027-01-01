import { inform } from '../ui/confirm';

export async function shareFile(name: string, content: string, mimeType: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: mimeType }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export async function shareText(message: string) {
  if (navigator.share) return navigator.share({ text: message }).catch(() => {});
  inform('Reçu', message);
}
export const shareLabels = (name: string, html: string) => shareFile(`${name}.html`, html, 'text/html');
