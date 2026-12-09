import { useState, useCallback } from 'react';
import { getSafeRoute } from '../services/maps/routingService';
import { useReports } from './useReports';
import toast from 'react-hot-toast';

export function useSafeRoute() {
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState(null);
  const [safety, setSafety] = useState(null);
  const [routeMeta, setRouteMeta] = useState(null);
  const { reports } = useReports();

  const calculateSafeRoute = useCallback(
    async (source, destination, mode = 'walking', trafficEnabled = false) => {
      if (!source || !destination || !source.lat || !destination.lat) {
        toast.error('Please specify valid starting point and destination.');
        return;
      }
      setLoading(true);
      try {
        const result = await getSafeRoute(source, destination, mode, reports, trafficEnabled);
        setRoute(result.route);
        setSafety({
          score: result.safetyScore,
          nearDangerZones: result.nearDangerZones || [],
          details: result.details,
        });
        setRouteMeta({
          distanceKm: result.distanceKm,
          durationMins: result.durationMins,
          mode: result.mode,
        });

        const score = result.safetyScore;
        const msg =
          score >= 80
            ? `Safety Score: ${score}/100 (Optimal route based on reports)`
            : score >= 50
            ? `Safety Score: ${score}/100 (Moderate risk near reported zones)`
            : `Safety Score: ${score}/100 (Detour generated around reported danger)`;
        toast(msg, { duration: 4500, icon: score >= 80 ? '🛡️' : score >= 50 ? '⚠️' : '🚨' });
      } catch (err) {
        console.error('Route calculation error:', err);
        toast.error(err.message || 'Route calculation failed. Check network connectivity.');
        setRoute(null);
        setSafety(null);
        setRouteMeta(null);
      } finally {
        setLoading(false);
      }
    },
    [reports]
  );

  return { loading, route, safety, routeMeta, calculateSafeRoute };
}
