import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import ReportZoneModal from '../components/reports/ReportZoneModal';
import { useReports } from '../hooks/useReports';
import DiscussionModal from '../components/reports/DiscussionModal';
import ReportLocation from '../components/reports/ReportLocation';
import { useAuth } from '../context/AuthContext';

const typeIcons = {
  assault: '🛑',
  theft: '💰',
  harassment: '⚠️',
  accident: '🚗',
  suspicious_activity: '👀',
  road_hazard: '🚧',
  medical_emergency: '🩺',
  poor_lighting: '💡',
  other: '📌',
};

const typeColors = {
  assault: '#e63946',
  theft: '#f4a261',
  harassment: '#e76f51',
  accident: '#dc2626',
  suspicious_activity: '#7c3aed',
  road_hazard: '#d97706',
  medical_emergency: '#0891b2',
  poor_lighting: '#ffb703',
  other: '#6c757d',
};

export default function Reports() {
  const { reports, loading, isCloudActive, confirmReport } = useReports();
  const { user, openAuthModal } = useAuth();
  const [filter, setFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedReport, setSelectedReport] = useState(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportPosition, setReportPosition] = useState(null);

  const startNewReport = () => {
    if (!navigator.geolocation) {
      toast.error('Location is unavailable. Open the Map tab and tap the incident location.');
      return;
    }
    toast.loading('Getting your current location...', { id: 'report-location' });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        toast.dismiss('report-location');
        setReportPosition({ lat: position.coords.latitude, lng: position.coords.longitude });
        setReportModalOpen(true);
      },
      () => {
        toast.dismiss('report-location');
        toast.error('Could not get your location. You can select the location by tapping the map.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  };

  const filteredReports = useMemo(() => {
    return reports
      .filter((r) => {
        if (filter !== 'all' && r.type !== filter) return false;
        if (severityFilter !== 'all' && (r.severity || 'medium') !== severityFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'confirmed') {
          return (b.confirm_count || 0) - (a.confirm_count || 0);
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [reports, filter, severityFilter, sortBy]);

  return (
    <div className="reports-page" style={{ padding: '16px', maxWidth: '900px', margin: '0 auto', paddingBottom: '90px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <h1 style={{ color: 'var(--primary)', margin: '0 0 4px', fontSize: 'clamp(1.5rem,5vw,2rem)' }}>
            📋 Community Incident Feed
          </h1>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: '12px',
              background: isCloudActive ? '#dcfce7' : '#fef3c7',
              color: isCloudActive ? '#166534' : '#b45309',
            }}
          >
            {isCloudActive ? '⚡ LIVE REALTIME FEED (SUPABASE)' : 'STANDALONE LOCAL FEED'}
          </span>
        </div>
        <button
          onClick={startNewReport}
          style={{
            background: 'var(--primary)',
            color: '#fff',
            border: 0,
            borderRadius: 10,
            padding: '11px 16px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ＋ Report an incident
        </button>
      </div>

      {/* Filter and Sort Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Severity:</label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              fontSize: '12px',
            }}
          >
            <option value="all">All Severities</option>
            <option value="low">Low Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="high">High Alert</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Sort by:</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--card-bg)',
              color: 'var(--text)',
              fontSize: '12px',
            }}
          >
            <option value="newest">Newest First</option>
            <option value="confirmed">Most Confirmed</option>
          </select>
        </div>
      </div>

      {/* Category filter buttons */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '20px', overflowX: 'auto', paddingBottom: '5px' }}>
        {['all', 'accident', 'suspicious_activity', 'harassment', 'road_hazard', 'medical_emergency', 'assault', 'theft', 'poor_lighting', 'other'].map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            style={{
              padding: '8px 14px',
              borderRadius: '20px',
              border: `1px solid ${filter === t ? typeColors[t] || 'var(--primary)' : 'var(--border)'}`,
              background: filter === t ? typeColors[t] || 'var(--primary)' : 'var(--card-bg)',
              color: filter === t ? '#fff' : 'var(--text)',
              fontWeight: filter === t ? 'bold' : 'normal',
              cursor: 'pointer',
              fontSize: '13px',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
            }}
          >
            {t === 'all' ? 'All Types' : `${typeIcons[t]} ${t.replace('_', ' ')}`}
          </button>
        ))}
      </div>

      {loading && (
        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '20px 0' }}>
          Loading live incidents from Supabase…
        </p>
      )}

      {!loading && filteredReports.length === 0 && (
        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '40px 0' }}>
          No incident reports found for this filter. Be the first to report an incident using the button above or tap a location on the Map.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        {filteredReports.map((report) => (
          <div
            key={report.id}
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '16px',
              boxShadow: 'var(--shadow)',
            }}
          >
            {/* Top row: Icon, badge, confirmations, author, date */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '26px' }}>{typeIcons[report.type] || '📌'}</span>
              <span
                style={{
                  background: typeColors[report.type] || '#6c757d',
                  color: '#fff',
                  padding: '4px 12px',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  textTransform: 'capitalize',
                }}
              >
                {report.type.replace('_', ' ')}
              </span>

              {report.severity && (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '3px 8px',
                    borderRadius: '8px',
                    background: report.severity === 'high' ? '#fee2e2' : report.severity === 'medium' ? '#fef3c7' : '#ecfdf5',
                    color: report.severity === 'high' ? '#b91c1c' : report.severity === 'medium' ? '#b45309' : '#047857',
                  }}
                >
                  {report.severity}
                </span>
              )}

              {/* Confirmation count */}
              <span style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--primary)', marginLeft: 'auto' }}>
                👍 {report.confirm_count || 0}
              </span>

              <span style={{ color: 'var(--text-secondary)', fontSize: '12px', whiteSpace: 'nowrap' }}>
                {new Date(report.created_at).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            {/* Author note */}
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Reported by: <strong>{report.author_name || 'Community member'}</strong>
            </div>

            {/* Description */}
            <p style={{ margin: '0 0 10px', color: 'var(--text)', lineHeight: 1.4, fontSize: '14px' }}>
              {report.description || 'No description provided.'}
            </p>

            {/* Location name + Action buttons */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '15px',
                flexWrap: 'wrap',
                borderTop: '1px solid var(--border)',
                paddingTop: '10px',
              }}
            >
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                <ReportLocation lat={report.latitude} lng={report.longitude} />
              </span>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                <button
                  onClick={() => confirmReport(report.id)}
                  style={{
                    background: '#22c55e',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  ✓ Confirm
                </button>

                <button
                  onClick={() => setSelectedReport(report)}
                  style={{
                    background: 'var(--primary)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  💬 Discuss
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ReportZoneModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        position={reportPosition}
      />

      {selectedReport && (
        <DiscussionModal
          report={selectedReport}
          onClose={() => setSelectedReport(null)}
        />
      )}
    </div>
  );
}
