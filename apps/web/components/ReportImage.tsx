"use client";

import { useState, useEffect } from "react";
import type { ReportItem } from "@/lib/data";
import { get } from "@/lib/photoStore";

interface ReportImageProps {
  report: ReportItem;
  className?: string;
  alt?: string;
}

export default function ReportImage({ report, className, alt }: ReportImageProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    async function loadImage() {
      setLoading(true);
      setError(false);

      const gambar = report.gambar;

      if (
        gambar.startsWith("http://") ||
        gambar.startsWith("https://") ||
        gambar.startsWith("/")
      ) {
        setImageSrc(gambar);
        setLoading(false);
        return;
      }

      try {
        const photo = await get(report.id);
        if (cancelled) return;

        if (photo && photo.blob) {
          objectUrl = URL.createObjectURL(photo.blob);
          setImageSrc(objectUrl);
        } else {
          setError(true);
        }
      } catch {
        setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadImage();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [report.id, report.gambar]);

  const handleError = () => {
    setError(true);
    setImageSrc(null);
  };

  if (loading) {
    return (
      <div className={`bg-[#F7F9FC] flex items-center justify-center rounded-2xl overflow-hidden ${className ?? ""}`}>
        <span className="text-xs text-[#6B7280]">Memuat...</span>
      </div>
    );
  }

  if (error || !imageSrc) {
    return (
      <div
        className={`bg-[#E5E7EB] flex flex-col items-center justify-center rounded-2xl overflow-hidden ${className ?? ""}`}
      >
        <span className="text-sm text-[#6B7280]">Foto tidak tersedia</span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden rounded-2xl ${className ?? ""}`}>
      <img
        src={imageSrc}
        alt={alt ?? report.judul}
        onError={handleError}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}
