import { getDownloadURL, ref } from "firebase/storage";
import { useEffect, useState } from "react";

import { storage } from "../lib/firebase";

// Turns storage paths (as saved in an inspection report) into viewable URLs.
// Storage rules decide who is allowed to get one.
export function useStorageUrls(paths: string[] | undefined): string[] {
  const [urls, setUrls] = useState<string[]>([]);
  const key = (paths || []).join("|");

  useEffect(() => {
    let cancelled = false;
    if (!paths || paths.length === 0) {
      setUrls([]);
      return;
    }
    Promise.all(paths.map((path) => getDownloadURL(ref(storage, path)).catch(() => "")))
      .then((resolved) => {
        if (!cancelled) setUrls(resolved.filter(Boolean));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return urls;
}
