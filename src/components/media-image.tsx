import { useEffect, useState } from "react";
import { getBearerToken } from "@/lib/auth/client";

export function MediaImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(src);

  useEffect(() => {
    const token = getBearerToken();
    if (!src || !src.startsWith("/media/") || !token) {
      setUrl(src);
      return;
    }
    const ctrl = new AbortController();
    let objectUrl = "";
    fetch(src, { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error("media");
        return res.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setUrl(src);
      });
    return () => {
      ctrl.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (!url) return null;
  return <img src={url} alt={alt} className={className} />;
}
