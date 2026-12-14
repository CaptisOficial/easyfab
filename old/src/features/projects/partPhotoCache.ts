import { useEffect, useState } from "react";
import { readPartPhoto, type ResultsPartPhoto } from "../../lib/results-api";

const urlCache = new Map<string, string>();
const pendingCache = new Map<string, Promise<string | null>>();

function cacheKey(projectId: string, sha256: string): string {
  return `${projectId}:${sha256}`;
}

function bytesToUrl(bytes: number[], ext: "png" | "jpg"): Promise<string | null> {
  const mime = ext === "png" ? "image/png" : "image/jpeg";
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    return Promise.resolve(URL.createObjectURL(blob));
  }
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

/** Loads a part photo through the authorized IPC boundary with in-memory ObjectURL caching. */
export function loadPartPhotoUrl(projectId: string, photo: ResultsPartPhoto): Promise<string | null> {
  const key = cacheKey(projectId, photo.sha256);
  const existing = urlCache.get(key);
  if (existing) return Promise.resolve(existing);
  const inFlight = pendingCache.get(key);
  if (inFlight) return inFlight;

  const request = readPartPhoto(projectId, photo.sha256)
    .then(bytes => (bytes.length ? bytesToUrl(bytes, photo.ext) : null))
    .then(url => {
      pendingCache.delete(key);
      if (url) urlCache.set(key, url);
      return url;
    })
    .catch(() => {
      pendingCache.delete(key);
      return null;
    });

  pendingCache.set(key, request);
  return request;
}

/** Revokes cached ObjectURLs for a project (or all projects) to release browser memory. */
export function clearPartPhotoCache(projectId?: string): void {
  const prefix = projectId ? `${projectId}:` : null;
  for (const [key, url] of [...urlCache.entries()]) {
    if (!prefix || key.startsWith(prefix)) {
      if (url.startsWith("blob:") && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
      urlCache.delete(key);
    }
  }
  for (const key of [...pendingCache.keys()]) {
    if (!prefix || key.startsWith(prefix)) {
      pendingCache.delete(key);
    }
  }
}

export function useLazyPartPhoto(
  projectId: string,
  photo: ResultsPartPhoto | null | undefined,
  enabled: boolean,
): string | null {
  const key = photo ? cacheKey(projectId, photo.sha256) : null;
  const [src, setSrc] = useState<string | null>(() => (key ? (urlCache.get(key) ?? null) : null));

  useEffect(() => {
    if (!photo || !enabled) {
      setSrc(null);
      return;
    }
    const cached = urlCache.get(cacheKey(projectId, photo.sha256));
    if (cached) {
      setSrc(cached);
      return;
    }
    let active = true;
    void loadPartPhotoUrl(projectId, photo).then(url => {
      if (active) setSrc(url);
    });
    return () => {
      active = false;
    };
  }, [projectId, photo?.sha256, photo?.ext, enabled]);

  return src;
}
