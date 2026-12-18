import React, {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {Check, Copy, Download, ExternalLink, QrCode, X} from 'lucide-react';

interface QRCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurantName: string;
  slug: string;
  onOpenWebsite?: (slug: string) => void;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  isOpen,
  onClose,
  restaurantName,
  slug,
  onOpenWebsite,
}) => {
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const publicUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/r/${slug}` : `/r/${slug}`;

  useEffect(() => {
    if (!isOpen || !slug) return;
    let cancelled = false;

    QRCode.toDataURL(publicUrl, {
      width: 512,
      margin: 2,
      color: {dark: '#18181B', light: '#FFFFFF'},
    })
      .then((url) => {
        if (!cancelled) setPngDataUrl(url);
      })
      .catch(() => {
        // ignore
      });

    QRCode.toString(publicUrl, {
      type: 'svg',
      margin: 2,
      color: {dark: '#18181B', light: '#FFFFFF'},
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, slug, publicUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement('a');
    link.href = pngDataUrl;
    link.download = `${slug}-menu-qr.png`;
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], {type: 'image/svg+xml'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}-menu-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-amber-800">
              <QrCode className="h-3.5 w-3.5" />
              <span>Restaurant Website QR Code</span>
            </div>
            <h3 id="qr-modal-title" className="mt-1 font-display text-xl font-semibold text-zinc-950">
              {restaurantName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
            aria-label="Close QR modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center">
          <div className="rounded-xl border border-zinc-200 bg-white p-4">
            {pngDataUrl ? (
              <img
                src={pngDataUrl}
                alt={`QR code for ${restaurantName} online ordering website`}
                className="h-56 w-56"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center text-xs text-zinc-500">
                Generating QR code...
              </div>
            )}
          </div>

          <p className="mt-3 text-center text-xs text-zinc-600">
            Scanning this QR code opens <span className="font-mono text-zinc-900">/r/{slug}</span> directly in the customer&apos;s browser.
          </p>

          <div className="mt-4 flex w-full items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-700">
              {publicUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-100 shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!pngDataUrl}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={!svgMarkup}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download SVG</span>
            </button>
          </div>

          {onOpenWebsite && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWebsite(slug);
              }}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-950 hover:bg-amber-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Restaurant Website</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
