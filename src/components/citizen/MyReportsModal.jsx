import React, { useState, useEffect } from 'react';
import { incidentsService } from '../../services/api/incidentsService';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

export default function MyReportsModal({ isOpen, onClose }) {
  const { user, isConfigured } = useAuth();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !user || user.isGuest) return;

    setLoading(true);
    incidentsService
      .fetchUserReports(user.id)
      .then((data) => {
        setReports(data || []);
      })
      .catch((err) => {
        console.warn('Error loading user reports:', err);
      })
      .finally(() => setLoading(false));
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleDelete = async (reportId) => {
    if (!window.confirm('Are you sure you want to delete this incident report?')) return;
    try {
      const ok = await incidentsService.deleteIncident(reportId);
      if (ok) {
        setReports((prev) => prev.filter((r) => r.id !== reportId));
        toast.success('Report removed.');
      }
    } catch (err) {
      toast.error('Failed to delete report.');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          background: 'var(--card-bg)',
          color: 'var(--text)',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '560px',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px' }}>📋</span>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>My Submitted Reports</h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            ✕
          </button>
        </div>

        {/* Content list */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
              Loading your submitted incidents…
            </div>
          ) : reports.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)' }}>
              <div style={{ fontSize: '42px', marginBottom: '12px' }}>🛡️</div>
              <p style={{ fontWeight: 600, margin: '0 0 6px 0' }}>No reports submitted yet.</p>
              <p style={{ fontSize: '13px', margin: 0 }}>
                When you report danger zones or hazards on the map, you can monitor their operator review status here.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {reports.map((report) => {
                const isVerified = report.verification_status === 'verified';
                const isResolved = report.status === 'resolved';

                return (
                  <div
                    key={report.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '14px',
                      background: 'var(--bg-secondary)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '15px' }}>{report.title}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          Category: <strong>{report.category || 'Incident'}</strong> • Region:{' '}
                          <strong>{report.regions?.name || 'Local'}</strong>
                        </div>
                      </div>

                      {/* Badges */}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            background: isVerified ? '#10b98120' : '#f59e0b20',
                            color: isVerified ? '#10b981' : '#f59e0b',
                            border: `1px solid ${isVerified ? '#10b98140' : '#f59e0b40'}`,
                            textTransform: 'uppercase',
                          }}
                        >
                          {report.verification_status || 'unverified'}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '12px',
                            background: isResolved ? '#3b82f620' : '#6b728020',
                            color: isResolved ? '#3b82f6' : '#9ca3af',
                            border: `1px solid ${isResolved ? '#3b82f640' : '#6b728040'}`,
                            textTransform: 'uppercase',
                          }}
                        >
                          {report.status}
                        </span>
                      </div>
                    </div>

                    {report.description && (
                      <p style={{ fontSize: '13px', margin: 0, color: 'var(--text)' }}>
                        {report.description}
                      </p>
                    )}

                    {report.resolution_notes && (
                      <div
                        style={{
                          fontSize: '12px',
                          background: 'rgba(59, 130, 246, 0.1)',
                          borderLeft: '3px solid #3b82f6',
                          padding: '6px 10px',
                          borderRadius: '4px',
                          color: 'var(--text)',
                        }}
                      >
                        <strong>Operator Note:</strong> {report.resolution_notes}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: 'var(--text-secondary)',
                        paddingTop: '6px',
                        borderTop: '1px dashed var(--border)',
                      }}
                    >
                      <span>
                        🕒 {new Date(report.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      <button
                        onClick={() => handleDelete(report.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          fontWeight: 600,
                          cursor: 'pointer',
                          fontSize: '12px',
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '8px 18px',
              background: 'var(--bg-secondary)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
