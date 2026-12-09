import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../services/api/supabase';

const STORAGE_KEY = 'beware_discussions_local';

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function writeLocal(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.warn('Could not save discussions locally:', error);
  }
}

export function useDiscussions(zoneId) {
  const isCloud = isSupabaseConfigured();
  const [discussions, setDiscussions] = useState(() =>
    readLocal().filter((item) => item.zoneId === zoneId || item.zone_id === zoneId)
  );

  useEffect(() => {
    if (!zoneId) {
      setDiscussions([]);
      return;
    }

    if (isCloud) {
      supabase
        .from('zone_discussions')
        .select('*')
        .eq('zone_id', String(zoneId))
        .order('created_at', { ascending: true })
        .then(({ data, error }) => {
          if (!error && Array.isArray(data)) {
            const mapped = data.map((d) => ({
              id: d.id,
              zoneId: d.zone_id,
              comment: d.comment,
              rating: d.rating,
              userName: d.user_name || 'Community member',
              created_at: d.created_at,
            }));
            setDiscussions(mapped);
          }
        });

      // Realtime subscription
      const channelName = `discussions_${zoneId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'zone_discussions', filter: `zone_id=eq.${zoneId}` },
          (payload) => {
            const fresh = {
              id: payload.new.id,
              zoneId: payload.new.zone_id,
              comment: payload.new.comment,
              rating: payload.new.rating,
              userName: payload.new.user_name || 'Community member',
              created_at: payload.new.created_at,
            };
            setDiscussions((prev) => [...prev.filter((d) => d.id !== fresh.id), fresh]);
          }
        )
        .subscribe();

      return () => {
        try {
          supabase.removeChannel(channel);
        } catch (err) {
          console.warn('Error removing discussions channel:', err);
        }
      };
    } else {
      setDiscussions(readLocal().filter((item) => item.zoneId === zoneId || item.zone_id === zoneId));
    }
  }, [zoneId, isCloud]);

  const addDiscussion = useCallback(
    async (comment, rating, userName = 'Community member', userId = null) => {
      const item = {
        zone_id: String(zoneId),
        comment: comment.trim(),
        rating: Number(rating),
        user_name: userName,
        user_id: userId,
        created_at: new Date().toISOString(),
      };

      if (isCloud) {
        try {
          const { data, error } = await supabase.from('zone_discussions').insert([item]).select().single();
          if (!error && data) {
            const formatted = {
              id: data.id,
              zoneId: data.zone_id,
              comment: data.comment,
              rating: data.rating,
              userName: data.user_name,
              created_at: data.created_at,
            };
            setDiscussions((prev) => [...prev.filter((d) => d.id !== formatted.id), formatted]);
            return formatted;
          }
        } catch (err) {
          console.warn('Supabase discussion insert error:', err);
        }
      }

      // Local fallback
      const localItem = {
        ...item,
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        zoneId,
      };
      const localItems = [...readLocal(), localItem];
      writeLocal(localItems);
      setDiscussions((previous) => [...previous, localItem]);
      return localItem;
    },
    [zoneId, isCloud]
  );

  return { discussions, addDiscussion };
}
