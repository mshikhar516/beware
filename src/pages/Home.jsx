import React, { useState } from 'react';
import MapView from '../components/map/MapView';
import SearchBar from '../components/search/SearchBar';
import SOSButton from '../components/sos/SOSButton';
import ReportZoneModal from '../components/reports/ReportZoneModal';
import RiskIndicator from '../components/reports/RiskIndicator';
import CitizenAlertsBanner from '../components/citizen/CitizenAlertsBanner';
import MyReportsModal from '../components/citizen/MyReportsModal';
import SafePlacesModal from '../components/citizen/SafePlacesModal';
import { useSafeRoute } from '../hooks/useSafeRoute';
import { useRouteContext } from '../context/RouteContext';
import { useTraffic } from '../hooks/useTraffic';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function Home() {
  const [showReport, setShowReport] = useState(false);
  const [showMyReports, setShowMyReports] = useState(false);
  const [showSafePlaces, setShowSafePlaces] = useState(false);
  const [reportPosition, setReportPosition] = useState(null);
  const { route, safety, routeMeta, loading, calculateSafeRoute } = useSafeRoute();
  const { travelMode } = useRouteContext();
  const { trafficEnabled } = useTraffic();
  const { user } = useAuth();

  const handleMapClick = (latlng) => {
    setReportPosition(latlng);
    setShowReport(true);
  };

  const handleSearch = async (src, dest) => {
    if (!src || !dest) {
      toast.error('Please select both source and destination');
      return;
    }
    toast.loading('Calculating safest route...');
    await calculateSafeRoute(src, dest, travelMode, trafficEnabled);
    toast.dismiss();
  };

  const routeCoords = route?.geometry?.coordinates?.map(c => [c[1], c[0]]);

  return (
    <div style={{ position: 'relative', height: '100vh', width: '100%' }}>
      <MapView 
        onMapClick={handleMapClick} 
        routeCoords={routeCoords}
        safety={safety}
      />

      {/* Priority Safety Alerts Banner */}
      <CitizenAlertsBanner />
      
      {/* Top search overlay */}
      <div style={{
        position: 'absolute',
        top: '10px',
        left: '10px',
        right: '10px',
        zIndex: 500,
        maxWidth: '500px',
        margin: '0 auto'
      }}>
        <SearchBar onSearch={handleSearch} />
      </div>

      {/* Floating Citizen Shortcuts (Safe Points & My Reports) */}
      <div
        style={{
          position: 'absolute',
          top: '124px',
          right: '10px',
          zIndex: 490,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <button
          onClick={() => setShowSafePlaces(true)}
          style={{
            background: 'var(--card-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backdropFilter: 'blur(8px)',
          }}
          title="Nearby Safe Shelters & Emergency Points"
        >
          <span>🏛️</span>
          <span>Safe Points</span>
        </button>

        {user && !user.isGuest && (
          <button
            onClick={() => setShowMyReports(true)}
            style={{
              background: 'var(--card-bg)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backdropFilter: 'blur(8px)',
            }}
            title="Track status of my incident reports"
          >
            <span>📋</span>
            <span>My Reports</span>
          </button>
        )}
      </div>
      
      {/* Bottom overlay */}
      <div style={{
        position: 'absolute',
        bottom: '130px',
        left: '10px',
        right: '10px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        zIndex: 500
      }}>
        <SOSButton />
        {safety && (
          <RiskIndicator 
            score={safety.score} 
            meta={routeMeta} 
            details={safety.details} 
          />
        )}
      </div>
      
      {/* Loading overlay */}
      {loading && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'var(--card-bg)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          padding: '20px 30px',
          borderRadius: '12px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
          zIndex: 1000,
          textAlign: 'center'
        }}>
          <div style={{ fontSize: '28px', marginBottom: '10px' }}>🗺️</div>
          Finding safest route...
        </div>
      )}
      
      <ReportZoneModal 
        isOpen={showReport} 
        onClose={() => setShowReport(false)} 
        position={reportPosition} 
      />

      <MyReportsModal
        isOpen={showMyReports}
        onClose={() => setShowMyReports(false)}
      />

      <SafePlacesModal
        isOpen={showSafePlaces}
        onClose={() => setShowSafePlaces(false)}
      />
    </div>
  );
}