import { useState, useEffect, useCallback } from 'react';
import { incidentsService } from '../services/api/incidentsService';
import { isSupabaseConfigured } from '../services/api/supabase';

const STORAGE_KEY = 'saferoute_reports';
const REPORT_TTL_MS = 24 * 60 * 60 * 1000;
const REPORTS_EVENT = 'saferoute:reports-updated';

function notifyReportsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(REPORTS_EVENT));
}

function loadFromStorage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveToStorage(reports) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  } catch (error) {
    console.warn('Could not save reports locally:', error);
  }
}

function normalizeReport(report) {
  const created = report.created_at ? new Date(report.created_at) : new Date();
  const lat = Number(report.latitude);
  const lng = Number(report.longitude);
  return {
    id: report.id,
    user_id: report.user_id || null,
    author_name: report.author_name || 'Community member',
    title: report.title || `Incident - ${report.category || report.type || 'Alert'}`,
    type: report.category || report.type || 'other',
    severity: report.severity || 'medium',
    description: report.description || '',
    latitude: Number.isFinite(lat) ? lat : 0,
    longitude: Number.isFinite(lng) ? lng : 0,
    location_name: report.location_name || null,
    status: report.status || 'pending',
    verification_status: report.verification_status || 'unverified',
    confirm_count: Number(report.confirm_count || 0),
    rating: Number(report.rating || 0),
    created_at: Number.isNaN(created.getTime()) ? new Date().toISOString() : created.toISOString(),
  };
}

export function useReports() {
  const isCloudActive = isSupabaseConfigured();
  const [reports, setReports] = useState(() => {
    const now = Date.now();
    return loadFromStorage()
      .map(normalizeReport)
      .filter((r) => now - new Date(r.created_at).getTime() <= REPORT_TTL_MS);
  });
  const [loading, setLoading] = useState(false);

  // Sync from Supabase on mount + subscribe to real-time events
  useEffect(() => {
    let unsubscribe = () => {};

    if (isCloudActive) {
      setLoading(true);
      incidentsService
        .fetchIncidents()
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            const normalized = data.map(normalizeReport);
            setReports(normalized);
            saveToStorage(normalized);
          }
        })
        .catch((err) => console.warn('Supabase fetchIncidents error:', err))
        .finally(() => setLoading(false));

      // Realtime subscription
      unsubscribe = incidentsService.subscribeIncidents((payload) => {
        const { eventType, new: newRecord, old: oldRecord } = payload;
        if (eventType === 'INSERT') {
          const fresh = normalizeReport(newRecord);
          setReports((prev) => [fresh, ...prev.filter((r) => r.id !== fresh.id)]);
          notifyReportsChanged();
        } else if (eventType === 'UPDATE') {
          const updated = normalizeReport(newRecord);
          setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          notifyReportsChanged();
        } else if (eventType === 'DELETE') {
          setReports((prev) => prev.filter((r) => r.id !== oldRecord.id));
          notifyReportsChanged();
        }
      });
    }

    // Local event listeners for single-device updates
    const syncLocalReports = () => {
      const now = Date.now();
      const valid = loadFromStorage()
        .map(normalizeReport)
        .filter((r) => now - new Date(r.created_at).getTime() <= REPORT_TTL_MS);
      setReports(valid);
      saveToStorage(valid);
    };

    window.addEventListener(REPORTS_EVENT, syncLocalReports);
    window.addEventListener('storage', syncLocalReports);

    return () => {
      unsubscribe();
      window.removeEventListener(REPORTS_EVENT, syncLocalReports);
      window.removeEventListener('storage', syncLocalReports);
    };
  }, [isCloudActive]);

  const addReport = useCallback(
    async (report) => {
      const lat = Number(report.latitude);
      const lng = Number(report.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error('A valid incident location is required.');
      }

      if (isCloudActive) {
        try {
          const created = await incidentsService.createIncident({
            ...report,
            latitude: lat,
            longitude: lng,
          });
          const normalized = normalizeReport(created);
          setReports((prev) => [normalized, ...prev.filter((r) => r.id !== normalized.id)]);
          saveToStorage([normalized, ...loadFromStorage().filter((r) => r.id !== normalized.id)]);
          notifyReportsChanged();
          return normalized;
        } catch (err) {
          console.warn('Supabase createIncident error; saving locally:', err);
        }
      }

      // Standalone local fallback
      const localReport = normalizeReport({
        ...report,
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        latitude: lat,
        longitude: lng,
      });
      const next = [localReport, ...loadFromStorage()];
      saveToStorage(next);
      setReports(next);
      notifyReportsChanged();
      return localReport;
    },
    [isCloudActive]
  );

  const updateLocalReport = useCallback((reportId, changes) => {
    const next = loadFromStorage().map((report) =>
      report.id === reportId ? { ...report, ...changes } : report
    );
    saveToStorage(next);
    setReports(next);
    notifyReportsChanged();
  }, []);

  const confirmReport = useCallback(
    async (reportId) => {
      const current = reports.find((report) => report.id === reportId);
      const nextCount = (current?.confirm_count || 0) + 1;
      updateLocalReport(reportId, { confirm_count: nextCount });

      if (isCloudActive && !String(reportId).startsWith('local_')) {
        await incidentsService.confirmIncident(reportId, current?.confirm_count || 0);
      }
    },
    [reports, updateLocalReport, isCloudActive]
  );

  const rateReport = useCallback(
    async (reportId, newRating) => {
      updateLocalReport(reportId, { rating: newRating });
      if (isCloudActive && !String(reportId).startsWith('local_')) {
        await incidentsService.rateIncident(reportId, newRating);
      }
    },
    [updateLocalReport, isCloudActive]
  );

  const deleteReport = useCallback(
    async (reportId) => {
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      saveToStorage(loadFromStorage().filter((r) => r.id !== reportId));
      notifyReportsChanged();
      if (isCloudActive && !String(reportId).startsWith('local_')) {
        await incidentsService.deleteIncident(reportId);
      }
    },
    [isCloudActive]
  );

  return {
    reports,
    loading,
    isCloudActive,
    addReport,
    confirmReport,
    rateReport,
    deleteReport,
  };
}
