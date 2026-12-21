"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader } from "@zxing/browser";

interface QrScannerProps {
  onScan: (url: string) => void;
  onClose: () => void;
}

export default function QrScanner({
  onScan,
  onClose,
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    const reader = new BrowserQRCodeReader();
    let active = true;
    let controls: { stop: () => void } | undefined;

    async function startScanner() {
      try {
        const devices =
          await BrowserQRCodeReader.listVideoInputDevices();

        if (!active) return;

        if (devices.length === 0) {
          throw new Error("No camera was found on this device.");
        }

        const preferredCamera =
          devices.find((device) =>
            /back|rear|environment/i.test(device.label)
          ) ?? devices[0];

        const result = await reader.decodeFromVideoDevice(
          preferredCamera.deviceId,
          videoRef.current!,
          (scanResult) => {
            if (!active || !scanResult) return;

            const scannedText = scanResult.getText();

            try {
              const scannedUrl = new URL(scannedText);

              if (scannedUrl.origin !== window.location.origin) {
                setError(
                  "This QR code does not belong to this ProofPair application."
                );
                return;
              }

              const validRoute =
                /^\/student\/(import|request)\/[^/]+$/.test(
                  scannedUrl.pathname
                );

              if (!validRoute) {
                setError("This QR code is not a valid student wallet link.");
                return;
              }

              active = false;
              controls?.stop();
              onScan(scannedUrl.pathname + scannedUrl.search);
            } catch {
              setError("The QR code does not contain a valid link.");
            }
          }
        );

        controls = result;

        if (active) {
          setStarting(false);
        } else {
          result.stop();
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to start the camera."
          );
          setStarting(false);
        }
      }
    }

    void startScanner();

    return () => {
      active = false;
      controls?.stop();
    };
  }, [onScan]);

  return (
    <div className="student-modal-overlay">
      <section
        className="student-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-scanner-title"
      >
        <div className="student-modal-heading">
          <div>
            <span className="student-modal-overline">
              STUDENT WALLET
            </span>
            <h2 id="qr-scanner-title">Scan QR code</h2>
            <p>Position the ProofPair QR code inside the camera frame.</p>
          </div>

          <button
            className="student-close"
            onClick={onClose}
            aria-label="Close QR scanner"
          >
            ×
          </button>
        </div>

        <div className="student-qr-video">
          <video
            ref={videoRef}
            muted
            playsInline
            style={{
              width: "100%",
              display: "block",
              borderRadius: 12,
            }}
          />
        </div>

        {starting && !error && (
          <p>Starting camera...</p>
        )}

        {error && (
          <p role="alert" className="student-demo-note">
            {error}
          </p>
        )}

        <button
          className="student-decline-button"
          onClick={onClose}
        >
          Cancel scanning
        </button>
      </section>
    </div>
  );
}
