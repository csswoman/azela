'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';
import { Icon } from '@/components/ui/Icon';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  isEs: boolean;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected,
  isEs,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const callbacks = useRef({ onDetected, onClose });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => { callbacks.current = { onDetected, onClose }; }, [onDetected, onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    let controls: IScannerControls | undefined;
    setErrorMsg(null);
    setManualCode('');

    async function startScanner() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        if (!active || !videoRef.current) return;
        const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.ITF,
        ]]]);
        const reader = new BrowserMultiFormatReader(hints);
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result, _error, scannerControls) => {
            const code = result?.getText();
            if (!active || !code || !/^\d{4,18}$/.test(code)) return;
            active = false;
            scannerControls.stop();
            callbacks.current.onDetected(code);
            callbacks.current.onClose();
          },
        );
        if (!active) controls.stop();
      } catch {
        if (active) setErrorMsg(isEs
          ? 'La cámara no está disponible. Puedes ingresar el código manualmente.'
          : 'The camera is unavailable. You can enter the code manually.');
      }
    }

    void startScanner();
    return () => {
      active = false;
      controls?.stop();
    };
  }, [isOpen, isEs]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!/^\d{4,18}$/.test(clean)) return;
    onDetected(clean);
    onClose();
  };

  return (
    <dialog ref={dialogRef} onCancel={onClose} aria-labelledby="scanner-modal-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] bg-card border border-border rounded-2xl shadow-2xl text-foreground overscroll-contain backdrop:bg-black/60 backdrop:overflow-hidden backdrop:overscroll-contain">
      <div className="flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-border bg-card/60">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-2xl">barcode_scanner</span>
            <h2 id="scanner-modal-title" className="text-base sm:text-lg font-semibold text-foreground">
              {isEs ? 'Escanear producto' : 'Scan product'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="size-9 inline-flex items-center justify-center rounded-full hover:bg-muted text-muted-foreground transition-colors"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="relative bg-black flex-1 min-h-[260px] max-h-[360px] flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            playsInline
            muted
          />

          {/* Scanner Overlay Guide */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-8">
            <div className="relative w-64 h-36 border-2 border-primary/70 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
              <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-primary" />
              <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-primary" />
              <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-primary" />
              <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-primary" />
              <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-0.5 bg-primary/80 animate-pulse" />
            </div>
          </div>

          {errorMsg && (
            <div className="absolute inset-0 bg-background/90 p-6 flex flex-col items-center justify-center text-center gap-3">
              <span className="material-symbols-outlined text-destructive text-4xl">no_photography</span>
              <p className="text-sm text-foreground font-medium">{errorMsg}</p>
            </div>
          )}
        </div>

        {/* Footer / Manual input fallback */}
        <div className="p-4 sm:p-5 flex flex-col gap-3 bg-card border-t border-border">
          <p className="text-xs text-muted-foreground text-center">
            {isEs
              ? 'Apunta la cámara al código de barras del producto o ingrésalo manualmente:'
              : 'Point camera at the barcode or enter it manually:'}
          </p>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              pattern="[0-9]{4,18}"
              required
              aria-label={isEs ? 'Código de barras' : 'Barcode'}
              inputMode="numeric"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={isEs ? 'Ej. 7751234567890' : 'E.g. 7751234567890'}
              className="min-w-0 flex-1 bg-muted/50 border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 font-mono"
            />
            <button
              type="submit"
              disabled={!manualCode.trim()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium px-4 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50"
            >
              {isEs ? 'Buscar' : 'Search'}
            </button>
          </form>

          <p className="text-[11px] text-muted-foreground/80 text-center flex items-center justify-center gap-1 mt-1">
            <Icon name="check" size={12} weight="bold" />
            {isEs
              ? 'Base de datos abierta provista por Open Food Facts'
              : 'Open database provided by Open Food Facts'}
          </p>
        </div>
      </div>
    </dialog>
  );
};
