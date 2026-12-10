import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeBox({ value, size = 88, label }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white text-[11px] font-mono text-slate-900"
        style={{ width: size, height: size }}
      >
        {value}
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2">
      <img
        src={dataUrl}
        alt={label || `QR pickup code ${value}`}
        width={size}
        height={size}
        className="block rounded"
        referrerPolicy="no-referrer"
      />
      <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-900 tabular-nums">
        {value}
      </span>
    </div>
  );
}
