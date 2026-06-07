'use client';

import { useState, useCallback } from 'react';
import type { EnhancedArtSceneCatalog } from '../art-scene-catalog';

export interface UseSceneCatalogReturn {
  catalog: EnhancedArtSceneCatalog | null;
  loading: boolean;
  error: string | null;
  scan: (force?: boolean, scenePath?: string, includeAll?: boolean) => Promise<EnhancedArtSceneCatalog | null>;
  refresh: (scenePath?: string, includeAll?: boolean) => Promise<EnhancedArtSceneCatalog | null>;
  loadFromJson: (data: unknown) => void;
  clear: () => void;
}

/**
 * Hook for fetching and caching the enhanced art scene catalog.
 * Supports MCP scanning with optional scene path, JSON import, and manual clearing.
 */
export function useSceneCatalog(): UseSceneCatalogReturn {
  const [catalog, setCatalog] = useState<EnhancedArtSceneCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scan = useCallback(async (force = false, scenePath?: string, includeAll = false): Promise<EnhancedArtSceneCatalog | null> => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (force) params.set('force', 'true');
      if (includeAll) params.set('all', 'true');
      if (scenePath) params.set('scenePath', scenePath);
      const qs = params.toString() ? `?${params.toString()}` : '';

      const res = await fetch(`/api/art-catalog/scan-enhanced${qs}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `Scan failed: HTTP ${res.status}`);
      }
      const cat = data as EnhancedArtSceneCatalog;
      if (cat.objects.length === 0) {
        throw new Error(
          includeAll
            ? `No renderable art objects found${scenePath ? ` in scene "${scenePath}"` : ''}. Ensure the art scene is open in Unity and contains mesh objects.`
            : scenePath
              ? `No art objects found in scene "${scenePath}". Ensure the scene contains objects with VRse prefixes (GRB_, TCH_, PVT_, PP_, SMP_), or use the full scan.`
              : 'No art objects found. Provide the art scene path so the scanner can open the correct scene in Unity.'
        );
      }
      setCatalog(cat);
      return cat;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback((scenePath?: string, includeAll = false) => scan(true, scenePath, includeAll), [scan]);

  const loadFromJson = useCallback((data: unknown) => {
    try {
      const typed = data as EnhancedArtSceneCatalog;
      if (typed.objects && Array.isArray(typed.objects)) {
        setCatalog(typed);
        setError(null);
      } else {
        setError('Invalid catalog JSON — expected { objects: [...] }');
      }
    } catch {
      setError('Failed to parse catalog JSON');
    }
  }, []);

  const clear = useCallback(() => {
    setCatalog(null);
    setError(null);
  }, []);

  return { catalog, loading, error, scan, refresh, loadFromJson, clear };
}
