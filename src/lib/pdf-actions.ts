/** PDF actions shared by every assessment module. */

/** Force a real download (rather than an inline preview, which on mobile
 *  Safari offers no save option). Falls back to opening inline if the blob
 *  fetch is blocked (e.g. a cross-origin storage URL). */
export async function downloadPdf(url: string, filename: string) {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename.replace(/[/\\?%*:|"<>]/g, '-');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

/** Open the PDF in our own viewer, which always renders Share/Download
 *  controls regardless of the browser's built-in PDF chrome. */
export function viewPdf(url: string, title: string) {
  const href = `/pt-os/pdf-viewer?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`;
  window.open(href, '_blank', 'noopener');
}
