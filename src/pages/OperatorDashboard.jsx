import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { rbacService } from '../services/api/rbacService';
import { incidentsService } from '../services/api/incidentsService';
import { helpNetworkService } from '../services/api/helpNetworkService';
import { MapContainer, TileLayer, Circle, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';

export default function OperatorDashboard() {
  const { user, profile, isAdmin } = useAuth();
  const [regions, setRegions] = useState([]);
  const [selectedRegionId, setSelectedRegionId] = useState('');
  const [incidents, setIncidents] = useState([]);
  const [helpRequests, setHelpRequests] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, verified: 0, urgent: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('incidents'); // 'incidents' | 'map' | 'coordination' | 'trends'

  // Incident filter states
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');

  // Review Modal state
  const [reviewModalIncident, setReviewModalIncident] = useState(null);
  const [actionTimeline, setActionTimeline] = useState([]);
  const [newStatus, setNewStatus] = useState('');
  const [newVerification, setNewVerification] = useState('');
  const [newPriority, setNewPriority] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // 1. Load Operator's Authorized Regions
  const loadRegions = useCallback(async () => {
    try {
      let authorized = [];
      if (isAdmin) {
        // Admins can inspect any active region
        authorized = await rbacService.fetchRegions('active');
      } else if (user?.id) {
        // Operators only load their assigned regions
        authorized = await rbacService.fetchOperatorRegions(user.id);
      }
      setRegions(authorized || []);
      if (authorized.length > 0) {
        setSelectedRegionId((prev) => prev || authorized[0].id);
      }
    } catch (err) {
      console.warn('Error loading operator regions:', err);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    loadRegions();
  }, [loadRegions]);

  // 2. Load Incidents, Stats & Help Requests for Selected Region
  const loadRegionData = useCallback(async (regionId) => {
    if (!regionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [incidentsData, statsData, helpData] = await Promise.all([
        incidentsService.fetchIncidents(regionId),
        rbacService.fetchRegionStats(regionId),
        helpNetworkService.fetchHelpRequests(),
      ]);

      setIncidents(incidentsData || []);
      setStats(statsData || { total: 0, pending: 0, verified: 0, urgent: 0, resolved: 0 });
      setHelpRequests(helpData || []);
    } catch (err) {
      console.warn('Error loading region data:', err);
      toast.error('Failed to load regional data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedRegionId) {
      loadRegionData(selectedRegionId);
    }
  }, [selectedRegionId, loadRegionData]);

  // 3. Real-time Incident updates for Operator
  useEffect(() => {
    const unsub = incidentsService.subscribeIncidents((payload) => {
      if (selectedRegionId) {
        loadRegionData(selectedRegionId);
      }
    });
    return () => unsub();
  }, [selectedRegionId, loadRegionData]);

  const selectedRegion = regions.find((r) => r.id === selectedRegionId) || null;

  // Filtered incidents queue
  const filteredIncidents = incidents.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
    if (verificationFilter !== 'all' && item.verification_status !== verificationFilter) return false;
    return true;
  });

  // Open Review & Action Modal
  const openReviewModal = async (incident) => {
    setReviewModalIncident(incident);
    setNewStatus(incident.status || 'pending');
    setNewVerification(incident.verification_status || 'unverified');
    setNewPriority(incident.priority || 'normal');
    setResolutionNotes(incident.resolution_notes || '');

    // Fetch action history / audit logs for this incident
    try {
      const logs = await rbacService.fetchAuditLogs({ incidentId: incident.id });
      setActionTimeline(logs || []);
    } catch (err) {
      setActionTimeline([]);
    }
  };

  const closeReviewModal = () => {
    setReviewModalIncident(null);
    setActionTimeline([]);
  };

  // Submit Operator Verification / Action
  const handleSaveAction = async () => {
    if (!reviewModalIncident) return;
    setSubmittingAction(true);
    try {
      await rbacService.updateIncidentStatus(reviewModalIncident.id, {
        status: newStatus,
        verification_status: newVerification,
        priority: newPriority,
        resolution_notes: resolutionNotes.trim(),
        region_id: reviewModalIncident.region_id || selectedRegionId,
      });

      toast.success('Incident status and timeline updated!');
      closeReviewModal();
      loadRegionData(selectedRegionId);
    } catch (err) {
      toast.error(err.message || 'Failed to update incident.');
    } finally {
      setSubmittingAction(false);
    }
  };

  if (!isAdmin && regions.length === 0 && !loading) {
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', padding: '24px', textAlign: 'center' }}>
        <div style={{ fontSize: '56px', marginBottom: '16px' }}>🗺️</div>
        <h2 style={{ fontSize: '24px', fontWeight: 800 }}>No Region Assigned</h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '480px', margin: '10px auto 24px' }}>
          Your account is recognized as an <strong>Incident Operator</strong>, but an administrator has not yet assigned you to a geographical sector.
        </p>
        <div style={{ display: 'inline-block', background: 'var(--card-bg)', border: '1px solid var(--border)', padding: '16px 24px', borderRadius: '12px' }}>
          Operator ID: <code>{user?.id}</code>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto', color: 'var(--text)' }}>
      {/* Top Header & Region Switcher */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          marginBottom: '20px',
          background: 'var(--card-bg)',
          padding: '16px 20px',
          borderRadius: '16px',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '22px' }}>🛡️</span>
            <h1 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>
              Regional Operator Desk
            </h1>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: '8px',
                background: '#3b82f620',
                color: '#3b82f6',
                border: '1px solid #3b82f640',
              }}
            >
              OPERATIONAL LEVEL
            </span>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Logged in as <strong>{profile?.full_name || user?.email}</strong>
          </div>
        </div>

        {/* Region Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Assigned Sector:
          </label>
          <select
            value={selectedRegionId}
            onChange={(e) => setSelectedRegionId(e.target.value)}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {regions.map((reg) => (
              <option key={reg.id} value={reg.id}>
                {reg.name} ({reg.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          marginBottom: '20px',
        }}
      >
        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Total Incidents</div>
          <div style={kpiValueStyle}>{stats.total}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>In current region</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Pending Review</div>
          <div style={{ ...kpiValueStyle, color: '#f59e0b' }}>{stats.pending}</div>
          <div style={{ fontSize: '11px', color: '#f59e0b' }}>Requires operator action</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Urgent / High Priority</div>
          <div style={{ ...kpiValueStyle, color: '#ef4444' }}>{stats.urgent}</div>
          <div style={{ fontSize: '11px', color: '#ef4444' }}>Immediate attention</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Verified Incidents</div>
          <div style={{ ...kpiValueStyle, color: '#10b981' }}>{stats.verified}</div>
          <div style={{ fontSize: '11px', color: '#10b981' }}>Confirmed by operators</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Resolved Today</div>
          <div style={{ ...kpiValueStyle, color: '#3b82f6' }}>{stats.resolved}</div>
          <div style={{ fontSize: '11px', color: '#3b82f6' }}>Hazard cleared</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '16px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '8px',
        }}
      >
        <button
          onClick={() => setActiveTab('incidents')}
          style={tabButtonStyle(activeTab === 'incidents')}
        >
          📋 Priority Incident Queue ({filteredIncidents.length})
        </button>
        <button
          onClick={() => setActiveTab('map')}
          style={tabButtonStyle(activeTab === 'map')}
        >
          🗺️ Regional Safety Map & Hotspots
        </button>
        <button
          onClick={() => setActiveTab('coordination')}
          style={tabButtonStyle(activeTab === 'coordination')}
        >
          🤝 Assistance Coordination
        </button>
      </div>

      {/* TAB 1: INCIDENTS QUEUE & REVIEW */}
      {activeTab === 'incidents' && (
        <div>
          {/* Queue Filters */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'center',
              marginBottom: '16px',
              background: 'var(--card-bg)',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1px solid var(--border)',
            }}
          >
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Filters:</span>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={filterSelectStyle}
            >
              <option value="all">Status: All</option>
              <option value="pending">Status: Pending</option>
              <option value="investigating">Status: Investigating</option>
              <option value="resolved">Status: Resolved</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              style={filterSelectStyle}
            >
              <option value="all">Priority: All</option>
              <option value="urgent">Priority: Urgent</option>
              <option value="high">Priority: High</option>
              <option value="normal">Priority: Normal</option>
              <option value="low">Priority: Low</option>
            </select>

            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              style={filterSelectStyle}
            >
              <option value="all">Verification: All</option>
              <option value="unverified">Verification: Unverified</option>
              <option value="verified">Verification: Verified</option>
              <option value="rejected">Verification: Rejected</option>
            </select>

            {(statusFilter !== 'all' || priorityFilter !== 'all' || verificationFilter !== 'all') && (
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setPriorityFilter('all');
                  setVerificationFilter('all');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Reset Filters
              </button>
            )}
          </div>

          {/* Incidents Table / List */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
              Loading queue data…
            </div>
          ) : filteredIncidents.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '48px',
                background: 'var(--card-bg)',
                borderRadius: '16px',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <div style={{ fontSize: '36px', marginBottom: '8px' }}>✅</div>
              <h3 style={{ margin: '0 0 6px 0', fontWeight: 700 }}>Queue Clear</h3>
              <p style={{ margin: 0, fontSize: '13px' }}>
                No incidents match the selected regional filters.
              </p>
            </div>
          ) : (
            <div
              style={{
                background: 'var(--card-bg)',
                borderRadius: '16px',
                border: '1px solid var(--border)',
                overflow: 'hidden',
                boxShadow: 'var(--shadow)',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
                    <th style={thStyle}>Incident</th>
                    <th style={thStyle}>Category</th>
                    <th style={thStyle}>Priority</th>
                    <th style={thStyle}>Verification</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Reported</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredIncidents.map((incident) => {
                    const isUrgent = incident.priority === 'urgent' || incident.priority === 'high';
                    const isVerified = incident.verification_status === 'verified';

                    return (
                      <tr
                        key={incident.id}
                        style={{
                          borderBottom: '1px solid var(--border)',
                          background: isUrgent ? 'rgba(239, 68, 68, 0.04)' : 'transparent',
                        }}
                      >
                        <td style={tdStyle}>
                          <div style={{ fontWeight: 700 }}>{incident.title}</div>
                          {incident.location_name && (
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                              📍 {incident.location_name}
                            </div>
                          )}
                        </td>

                        <td style={tdStyle}>
                          <span style={{ textTransform: 'capitalize' }}>
                            {incident.category?.replace('_', ' ') || 'Other'}
                          </span>
                        </td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background:
                                incident.priority === 'urgent'
                                  ? '#ef4444'
                                  : incident.priority === 'high'
                                  ? '#f59e0b'
                                  : '#3b82f6',
                              color: '#fff',
                              textTransform: 'uppercase',
                            }}
                          >
                            {incident.priority || 'normal'}
                          </span>
                        </td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              color: isVerified ? '#10b981' : '#f59e0b',
                            }}
                          >
                            {isVerified ? '● Verified' : '○ ' + (incident.verification_status || 'Unverified')}
                          </span>
                        </td>

                        <td style={tdStyle}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '3px 8px',
                              borderRadius: '6px',
                              background:
                                incident.status === 'resolved'
                                  ? '#10b98120'
                                  : incident.status === 'investigating'
                                  ? '#3b82f620'
                                  : '#f59e0b20',
                              color:
                                incident.status === 'resolved'
                                  ? '#10b981'
                                  : incident.status === 'investigating'
                                  ? '#3b82f6'
                                  : '#f59e0b',
                              textTransform: 'uppercase',
                            }}
                          >
                            {incident.status}
                          </span>
                        </td>

                        <td style={tdStyle}>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            {new Date(incident.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </td>

                        <td style={{ ...tdStyle, textAlign: 'right' }}>
                          <button
                            onClick={() => openReviewModal(incident)}
                            style={{
                              padding: '6px 12px',
                              background: 'var(--primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              fontWeight: 700,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            Review & Verify
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGIONAL MAP & HOTSPOTS */}
      {activeTab === 'map' && selectedRegion && (
        <div
          style={{
            height: '620px',
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)',
            position: 'relative',
          }}
        >
          <MapContainer
            center={[selectedRegion.center_lat, selectedRegion.center_lng]}
            zoom={13}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Region Coverage Boundary */}
            <Circle
              center={[selectedRegion.center_lat, selectedRegion.center_lng]}
              radius={selectedRegion.radius_km * 1000}
              pathOptions={{
                color: '#3b82f6',
                fillColor: '#3b82f6',
                fillOpacity: 0.05,
                weight: 2,
                dashArray: '6, 6',
              }}
            >
              <Popup>
                <strong>{selectedRegion.name}</strong>
                <div>Coverage Radius: {selectedRegion.radius_km} km</div>
              </Popup>
            </Circle>

            {/* Regional Incidents */}
            {incidents.map((inc) => {
              const isUrgent = inc.priority === 'urgent' || inc.priority === 'high';
              return (
                <Circle
                  key={inc.id}
                  center={[inc.latitude, inc.longitude]}
                  radius={120}
                  pathOptions={{
                    color: isUrgent ? '#ef4444' : '#f59e0b',
                    fillColor: isUrgent ? '#ef4444' : '#f59e0b',
                    fillOpacity: 0.4,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div style={{ minWidth: '180px' }}>
                      <strong style={{ color: isUrgent ? '#ef4444' : '#f59e0b' }}>
                        {inc.title}
                      </strong>
                      <div style={{ fontSize: '12px', margin: '4px 0' }}>{inc.description}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        Priority: <strong>{inc.priority}</strong> • Status: <strong>{inc.status}</strong>
                      </div>
                    </div>
                  </Popup>
                </Circle>
              );
            })}
          </MapContainer>
        </div>
      )}

      {/* TAB 3: COMMUNITY ASSISTANCE COORDINATION */}
      {activeTab === 'coordination' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          <div
            style={{
              background: 'var(--card-bg)',
              borderRadius: '16px',
              border: '1px solid var(--border)',
              padding: '18px',
            }}
          >
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 800 }}>
              Active Citizen Help Requests ({helpRequests.length})
            </h3>
            {helpRequests.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                No active help requests in this sector.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {helpRequests.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      padding: '12px',
                      background: 'var(--bg-secondary)',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>{req.type}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      Requested by: {req.requester_name || 'Community member'}
                    </div>
                    {req.description && (
                      <div style={{ fontSize: '13px', marginTop: '4px' }}>{req.description}</div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: '11px' }}>
                      <span style={{ fontWeight: 700, color: req.status === 'open' ? '#ef4444' : '#10b981' }}>
                        STATUS: {req.status?.toUpperCase()}
                      </span>
                      <span>{new Date(req.created_at).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REVIEW & VERIFICATION MODAL */}
      {reviewModalIncident && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 3000,
            background: 'rgba(0,0,0,0.65)',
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
              maxWidth: '680px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
              border: '1px solid var(--border)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>
                  Incident Review & Verification
                </h3>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  ID: {reviewModalIncident.id}
                </div>
              </div>
              <button
                onClick={closeReviewModal}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-secondary)' }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 800 }}>{reviewModalIncident.title}</div>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Reported by <strong>{reviewModalIncident.author_name}</strong> • Category:{' '}
                  <strong>{reviewModalIncident.category}</strong>
                </div>
                {reviewModalIncident.description && (
                  <p style={{ fontSize: '14px', marginTop: '8px', lineHeight: 1.5 }}>
                    {reviewModalIncident.description}
                  </p>
                )}
              </div>

              {/* Status Controls */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                  background: 'var(--bg-secondary)',
                  padding: '14px',
                  borderRadius: '12px',
                }}
              >
                <div>
                  <label style={labelStyle}>Verification Status</label>
                  <select
                    value={newVerification}
                    onChange={(e) => setNewVerification(e.target.value)}
                    style={selectStyle}
                  >
                    <option value="unverified">Unverified</option>
                    <option value="verified">Verified (Official)</option>
                    <option value="rejected">Rejected (Fraud/Invalid)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Priority Level</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    style={selectStyle}
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent (Immediate Alert)</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Incident Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    style={selectStyle}
                  >
                    <option value="pending">Pending</option>
                    <option value="investigating">Under Investigation</option>
                    <option value="resolved">Resolved / Safe</option>
                  </select>
                </div>
              </div>

              {/* Resolution Notes */}
              <div>
                <label style={labelStyle}>Resolution & Operator Action Notes</label>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Explain actions taken, verification details, or why this was marked resolved..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text)',
                    fontSize: '13px',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              {/* Action History / Audit Trail */}
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, marginBottom: '8px' }}>
                  📜 Action History & Audit Log ({actionTimeline.length})
                </div>
                {actionTimeline.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    No previous operator reviews recorded.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '140px', overflowY: 'auto' }}>
                    {actionTimeline.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          fontSize: '12px',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <strong>{item.actor_name}</strong> ({item.actor_role}) executed{' '}
                        <code>{item.action_type}</code> at{' '}
                        {new Date(item.created_at).toLocaleString()}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '14px 20px',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              <button
                onClick={closeReviewModal}
                disabled={submittingAction}
                style={{
                  padding: '8px 16px',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAction}
                disabled={submittingAction}
                style={{
                  padding: '8px 20px',
                  background: 'var(--primary)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {submittingAction ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline Styles
const kpiCardStyle = {
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: '12px',
  padding: '16px',
  boxShadow: 'var(--shadow)',
};

const kpiTitleStyle = {
  fontSize: '12px',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  marginBottom: '6px',
};

const kpiValueStyle = {
  fontSize: '28px',
  fontWeight: 800,
  lineHeight: 1,
  marginBottom: '4px',
};

const tabButtonStyle = (active) => ({
  padding: '8px 16px',
  background: active ? 'var(--primary)' : 'none',
  color: active ? '#fff' : 'var(--text-secondary)',
  border: 'none',
  borderRadius: '8px',
  fontWeight: 700,
  fontSize: '13px',
  cursor: 'pointer',
  transition: 'all 0.2s',
});

const filterSelectStyle = {
  padding: '6px 12px',
  borderRadius: '8px',
  border: '1px solid var(--border)',
  background: 'var(--bg-secondary)',
  color: 'var(--text)',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
};

const thStyle = {
  padding: '12px 16px',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

const tdStyle = {
  padding: '12px 16px',
  verticalAlign: 'middle',
};

const labelStyle = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  textTransform: 'uppercase',
  marginBottom: '4px',
};

const selectStyle = {
  width: '100%',
  padding: '8px',
  borderRadius: '6px',
  border: '1px solid var(--border)',
  background: 'var(--card-bg)',
  color: 'var(--text)',
  fontSize: '13px',
  fontWeight: 600,
};
