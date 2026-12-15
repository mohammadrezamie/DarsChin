import { useEffect, useState } from 'react';
import { DownloadCloud } from 'lucide-react';
import { readExtensionArchive } from '../utils/extension-download';
import { isOfflinePreview } from '../config/preview-boundary';

const unavailable = 'دانلود افزونه در این نسخه در دسترس نیست. اگر فایل JSON دارید، هنوز می‌توانید آن را وارد کنید.';

export function ExtensionDownload({ id, className }: { id?: string; className: string }) {
  const [available, setAvailable] = useState<boolean | null>(() => isOfflinePreview() ? false : null);
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (isOfflinePreview()) {
      setAvailable(false);
      return;
    }
    const controller = new AbortController();
    fetch('/api/extension/availability', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => response.ok &&
        response.headers.get('Content-Type')?.split(';')[0] === 'application/json' &&
        (await response.json())?.available === true)
      .then(value => { if (!controller.signal.aborted) setAvailable(value === true); })
      .catch(() => { if (!controller.signal.aborted) setAvailable(false); });
    return () => controller.abort();
  }, []);

  if (available === null) return <p role="status">در حال بررسی دانلود افزونه…</p>;
  if (!available) return <p>{unavailable}</p>;

  async function download() {
    if (isOfflinePreview()) return;
    setFailed(false);
    setDownloading(true);
    try {
      const { blob, filename } = await readExtensionArchive(await fetch('/api/extension/download'));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      }
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  return <div>
    <button id={id} type="button" className={className} disabled={downloading} onClick={() => void download()}>
      <DownloadCloud className="w-4 h-4" aria-hidden="true" />
      {downloading ? 'در حال دانلود…' : failed ? 'تلاش دوباره برای دانلود' : 'دانلود افزونه (ZIP)'}
    </button>
    {failed && <p role="alert">فایل افزونه دریافت نشد. دوباره تلاش کنید یا فایل JSON را دستی وارد کنید.</p>}
  </div>;
}
