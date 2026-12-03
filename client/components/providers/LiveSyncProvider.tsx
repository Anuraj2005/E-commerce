'use client';

import { useEffect } from 'react';
import { subscribeToRealtimeEvent } from '@/lib/pusherClient';
import { useAuthStore } from '@/store/useAuthStore';
import { useCartStore } from '@/store/useCartStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import { Product } from '@/types';

export default function LiveSyncProvider({ children }: { children: React.ReactNode }) {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const loadInitialCatalog = useCatalogStore((s) => s.loadInitialCatalog);
  const applyLiveProductEvent = useCatalogStore((s) => s.applyLiveProductEvent);
  const syncProductStock = useCartStore((s) => s.syncProductStock);

  useEffect(() => {
    fetchMe();
    loadInitialCatalog();

    const handleProductUpdated = (payload: {
      action?: 'CREATE' | 'UPDATE' | 'DELETE';
      product?: Product;
      refresh?: boolean;
    }) => {
      if (payload?.refresh) {
        loadInitialCatalog();
        return;
      }
      if (!payload?.product || !payload.action) return;
      applyLiveProductEvent(payload.action, payload.product);
      syncProductStock(payload.product);
    };

    const unsubscribe = subscribeToRealtimeEvent('product:updated', handleProductUpdated);

    return () => {
      unsubscribe();
    };
  }, [fetchMe, loadInitialCatalog, applyLiveProductEvent, syncProductStock]);

  return <>{children}</>;
}
