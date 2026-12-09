import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { rbacService } from '../services/api/rbacService';
import { incidentsService } from '../services/api/incidentsService';
import { MapContainer, TileLayer, Circle, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState({
    totalIncidents: 0,
    activeRegions: 0,
    totalUsers: 0,
    totalOperators: 0,
    resolvedIncidents: 0,
    pendingIncidents: 0,
  });
  const [activeTab, setActiveTab] = useState('incidents'); // 'incidents' | 'regions' | 'operators' | 'users' | 'audits'

  // Data collections
  const [allIncidents, setAllIncidents] = useState([]);
  const [regions, setRegions] = useState([]);
  const [users, setUsers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Region Creation Modal state
  const [showRegionModal, setShowRegionModal] = useState(false);
  const [regionName, setRegionName] = useState('');
  const [regionCode, setRegionCode] = useState('');
  const [regionDesc, setRegionDesc] = useState('');
  const [regionLat, setRegionLat] = useState('12.9716');
  const [regionLng, setRegionLng] = useState('77.5946');
  const [regionRadius, setRegionRadius] = useState('15');
  const [savingRegion, setSavingRegion] = useState(false);

  // Operator Assignment Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignOperatorId, setAssignOperatorId] = useState('');
  const [assignRegionId, setAssignRegionId] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  // User search
  const [userSearch, setUserSearch] = useState('');

  // 1. Fetch Global Data
  const loadGlobalData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsData, incidentsData, regionsData, usersData, assignData, auditData] =
        await Promise.all([
          rbacService.fetchGlobalStats(),
          incidentsService.fetchIncidents(),
          rbacService.fetchRegions(),
          rbacService.fetchAllUsers(),
          rbacService.fetchAllAssignments(),
          rbacService.fetchAuditLogs({ limit: 60 }),
        ]);

      setStats(statsData || {});
      setAllIncidents(incidentsData || []);
      setRegions(regionsData || []);
      setUsers(usersData || []);
      setAssignments(assignData || []);
      setAuditLogs(auditData || []);
    } catch (err) {
      console.warn('Error loading admin dashboard data:', err);
      toast.error('Failed to load administrative platform data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGlobalData();
  }, [loadGlobalData]);

  // Create Region
  const handleCreateRegion = async (e) => {
    e.preventDefault();
    if (!regionName.trim() || !regionCode.trim()) {
      toast.error('Region name and unique code are required.');
      return;
    }

    setSavingRegion(true);
    try {
      await rbacService.createRegion({
        name: regionName.trim(),
        code: regionCode.trim().toUpperCase(),
        description: regionDesc.trim(),
        center_lat: parseFloat(regionLat),
        center_lng: parseFloat(regionLng),
        radius_km: parseFloat(regionRadius),
      });

      toast.success('Region created successfully!');
      setShowRegionModal(false);
      setRegionName('');
      setRegionCode('');
      setRegionDesc('');
      loadGlobalData();
    } catch (err) {
      toast.error(err.message || 'Could not create region.');
    } finally {
      setSavingRegion(false);
    }
  };

  // Assign Operator
  const handleAssignOperator = async (e) => {
    e.preventDefault();
    if (!assignOperatorId || !assignRegionId) {
      toast.error('Select both an operator and a region.');
      return;
    }

    setSavingAssign(true);
    try {
      await rbacService.assignOperatorRegion(assignOperatorId, assignRegionId);
      toast.success('Operator assigned to sector!');
      setShowAssignModal(false);
      setAssignOperatorId('');
      setAssignRegionId('');
      loadGlobalData();
    } catch (err) {
      toast.error(err.message || 'Could not assign operator.');
    } finally {
      setSavingAssign(false);
    }
  };

  // Remove Operator Assignment
  const handleRemoveAssignment = async (operatorId, regionId) => {
    if (!window.confirm('Remove operator from this region?')) return;
    try {
      await rbacService.removeOperatorRegion(operatorId, regionId);
      toast.success('Assignment removed.');
      loadGlobalData();
    } catch (err) {
      toast.error('Could not remove assignment.');
    }
  };

  // Change User Role
  const handleChangeRole = async (userId, newRole) => {
    try {
      await rbacService.setUserRole(userId, newRole);
      toast.success(`Role updated to ${newRole.toUpperCase()}`);
      loadGlobalData();
    } catch (err) {
      toast.error(err.message || 'Role change failed.');
    }
  };

  // Moderate / Delete Incident
  const handleDeleteIncident = async (incidentId) => {
    if (!window.confirm('Are you sure you want to permanently delete this report as fraudulent/spam?')) return;
    try {
      await incidentsService.deleteIncident(incidentId);
      await rbacService.logAction({
        action_type: 'INCIDENT_MODERATION_DELETE',
        incident_id: incidentId,
        details: { deleted_by: user?.id },
      });
      toast.success('Incident purged.');
      loadGlobalData();
    } catch (err) {
      toast.error('Could not delete incident.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.toLowerCase();
    return (
      u.email?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q) ||
      u.id?.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', color: 'var(--text)' }}>
      {/* Top Banner */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          marginBottom: '20px',
          background: 'var(--card-bg)',
          padding: '18px 24px',
          borderRadius: '16px',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '24px' }}>⚡</span>
            <h1 style={{ fontSize: '22px', fontWeight: 800, margin: 0 }}>
              Global Administration Console
            </h1>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '8px',
                background: '#10b98120',
                color: '#10b981',
                border: '1px solid #10b98140',
              }}
            >
              SUPERADMIN PRIVILEGES
            </span>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Full system governance, sector definitions, RBAC controls & audit trails
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => setShowRegionModal(true)}
            style={{
              padding: '8px 16px',
              background: 'var(--primary)',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            + Create Sector / Region
          </button>
          <button
            onClick={() => setShowAssignModal(true)}
            style={{
              padding: '8px 16px',
              background: 'var(--bg-secondary)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Assign Operator
          </button>
        </div>
      </div>

      {/* Global Platform Metrics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          marginBottom: '22px',
        }}
      >
        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Total Incidents</div>
          <div style={kpiValueStyle}>{stats.totalIncidents}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Across all sectors</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Active Sectors</div>
          <div style={{ ...kpiValueStyle, color: '#3b82f6' }}>{stats.activeRegions}</div>
          <div style={{ fontSize: '11px', color: '#3b82f6' }}>Coverage areas configured</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Platform Users</div>
          <div style={kpiValueStyle}>{stats.totalUsers}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Registered accounts</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Authorized Operators</div>
          <div style={{ ...kpiValueStyle, color: '#10b981' }}>{stats.totalOperators}</div>
          <div style={{ fontSize: '11px', color: '#10b981' }}>Field & regional desk</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Pending Moderation</div>
          <div style={{ ...kpiValueStyle, color: '#f59e0b' }}>{stats.pendingIncidents}</div>
          <div style={{ fontSize: '11px', color: '#f59e0b' }}>Awaiting verification</div>
        </div>

        <div style={kpiCardStyle}>
          <div style={kpiTitleStyle}>Resolved Incidents</div>
          <div style={{ ...kpiValueStyle, color: '#8b5cf6' }}>{stats.resolvedIncidents}</div>
          <div style={{ fontSize: '11px', color: '#8b5cf6' }}>Hazards safely cleared</div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '18px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '8px',
          overflowX: 'auto',
        }}
      >
        <button onClick={() => setActiveTab('incidents')} style={tabButtonStyle(activeTab === 'incidents')}>
          🌐 Global Incidents & Map ({allIncidents.length})
        </button>
        <button onClick={() => setActiveTab('regions')} style={tabButtonStyle(activeTab === 'regions')}>
          🗺️ Region Management ({regions.length})
        </button>
        <button onClick={() => setActiveTab('operators')} style={tabButtonStyle(activeTab === 'operators')}>
          🛡️ Operator Assignments ({assignments.length})
        </button>
        <button onClick={() => setActiveTab('users')} style={tabButtonStyle(activeTab === 'users')}>
          👥 Users & RBAC Roles ({users.length})
        </button>
        <button onClick={() => setActiveTab('audits')} style={tabButtonStyle(activeTab === 'audits')}>
          📜 System Audit Logs ({auditLogs.length})
        </button>
      </div>

      {/* TAB 1: GLOBAL INCIDENTS & MAP */}
      {activeTab === 'incidents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Global Leaflet Map */}
          <div
            style={{
              height: '380px',
              borderRadius: '16px',
              overflow: 'hidden',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <MapContainer center={[12.9716, 77.5946]} zoom={11} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {/* Region Boundaries */}
              {regions.map((reg) => (
                <Circle
                  key={reg.id}
                  center={[reg.center_lat, reg.center_lng]}
                  radius={reg.radius_km * 1000}
                  pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.05, weight: 1.5 }}
                >
                  <Popup>
                    <strong>{reg.name}</strong> ({reg.code})
                  </Popup>
                </Circle>
              ))}

              {/* Incidents Pins */}
              {allIncidents.map((inc) => (
                <Circle
                  key={inc.id}
                  center={[inc.latitude, inc.longitude]}
                  radius={140}
                  pathOptions={{
                    color: inc.priority === 'urgent' ? '#ef4444' : '#f59e0b',
                    fillColor: inc.priority === 'urgent' ? '#ef4444' : '#f59e0b',
                    fillOpacity: 0.5,
                  }}
                >
                  <Popup>
                    <div>
                      <strong>{inc.title}</strong>
                      <div style={{ fontSize: '11px', marginTop: '2px' }}>
                        Region: {inc.regions?.name || 'Unassigned'} • Status: {inc.status}
                      </div>
                    </div>
                  </Popup>
                </Circle>
              ))}
            </MapContainer>
          </div>

          {/* Incidents Table */}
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
                  <th style={thStyle}>Sector</th>
                  <th style={thStyle}>Category</th>
                  <th style={thStyle}>Priority</th>
                  <th style={thStyle}>Verification</th>
                  <th style={thStyle}>Status</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Admin Actions</th>
                </tr>
              </thead>
              <tbody>
                {allIncidents.map((inc) => (
                  <tr key={inc.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={tdStyle}>
                      <div style={{ fontWeight: 700 }}>{inc.title}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        Reported by {inc.author_name}
                      </div>
                    </td>
                    <td style={tdStyle}>{inc.regions?.name || 'General / Auto'}</td>
                    <td style={tdStyle}>{inc.category}</td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background: inc.priority === 'urgent' ? '#ef4444' : '#3b82f6',
                          color: '#fff',
                          textTransform: 'uppercase',
                        }}
                      >
                        {inc.priority || 'normal'}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: inc.verification_status === 'verified' ? '#10b981' : '#f59e0b',
                        }}
                      >
                        {inc.verification_status}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: inc.status === 'resolved' ? '#10b98120' : '#f59e0b20',
                          color: inc.status === 'resolved' ? '#10b981' : '#f59e0b',
                        }}
                      >
                        {inc.status}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}>
                      <button
                        onClick={() => handleDeleteIncident(inc.id)}
                        style={{
                          padding: '5px 10px',
                          background: '#ef444420',
                          color: '#ef4444',
                          border: '1px solid #ef444440',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title="Moderate / Delete report"
                      >
                        Purge
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REGION MANAGEMENT */}
      {activeTab === 'regions' && (
        <div
          style={{
            background: 'var(--card-bg)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            overflow: 'hidden',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Sector Name</th>
                <th style={thStyle}>Code</th>
                <th style={thStyle}>Center Coordinates</th>
                <th style={thStyle}>Radius</th>
                <th style={thStyle}>Status</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {regions.map((reg) => (
                <tr key={reg.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={tdStyle}>
                    <div style={{ fontWeight: 700 }}>{reg.name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{reg.description}</div>
                  </td>
                  <td style={tdStyle}>
                    <code>{reg.code}</code>
                  </td>
                  <td style={tdStyle}>
                    {reg.center_lat.toFixed(4)}, {reg.center_lng.toFixed(4)}
                  </td>
                  <td style={tdStyle}>{reg.radius_km} km</td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: reg.status === 'active' ? '#10b98120' : '#ef444420',
                        color: reg.status === 'active' ? '#10b981' : '#ef4444',
                      }}
                    >
                      {reg.status?.toUpperCase()}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <button
                      onClick={async () => {
                        const newStatus = reg.status === 'active' ? 'inactive' : 'active';
                        await rbacService.updateRegion(reg.id, { status: newStatus });
                        toast.success(`Region status updated to ${newStatus}`);
                        loadGlobalData();
                      }}
                      style={{
                        padding: '4px 10px',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Toggle {reg.status === 'active' ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: OPERATOR ASSIGNMENTS */}
      {activeTab === 'operators' && (
        <div
          style={{
            background: 'var(--card-bg)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Assigned Regional Operators</h3>
            <button
              onClick={() => setShowAssignModal(true)}
              style={{
                padding: '6px 14px',
                background: 'var(--primary)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              + New Assignment
            </button>
          </div>

          {assignments.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              No operators currently assigned to sectors. Click "+ New Assignment" above.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
                  <th style={thStyle}>Operator Name</th>
                  <th style={thStyle}>Operator Email</th>
                  <th style={thStyle}>Assigned Region</th>
                  <th style={thStyle}>Sector Code</th>
                  <th style={thStyle}>Assigned On</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={tdStyle}>
                      <strong>{item.profiles?.full_name || 'Operator'}</strong>
                    </td>
                    <td style={tdStyle}>{item.profiles?.email}</td>
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                        {item.regions?.name}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <code>{item.regions?.code}</code>
                    </td>
                    <td style={tdStyle}>{new Date(item.assigned_at).toLocaleDateString()}</td>
                    <td style={{ ...tdStyle, textAlign: 'right' }}>
                      <button
                        onClick={() => handleRemoveAssignment(item.operator_id, item.region_id)}
                        style={{
                          padding: '4px 10px',
                          background: '#ef444420',
                          color: '#ef4444',
                          border: '1px solid #ef444440',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Unassign
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 4: USERS & RBAC ROLES */}
      {activeTab === 'users' && (
        <div
          style={{
            background: 'var(--card-bg)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Manage User Roles & Permissions</h3>
            <input
              type="text"
              placeholder="Search users by name, email or role…"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text)',
                fontSize: '13px',
                width: '280px',
              }}
            />
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>User</th>
                <th style={thStyle}>Email</th>
                <th style={thStyle}>Current Role</th>
                <th style={thStyle}>Joined</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Change Role</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={tdStyle}>
                    <div style={{ fontWeight: 700 }}>{u.full_name || 'User'}</div>
                    <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>ID: {u.id}</div>
                  </td>
                  <td style={tdStyle}>{u.email}</td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background:
                          u.role === 'admin'
                            ? '#10b98120'
                            : u.role === 'operator'
                            ? '#3b82f620'
                            : '#f59e0b20',
                        color:
                          u.role === 'admin'
                            ? '#10b981'
                            : u.role === 'operator'
                            ? '#3b82f6'
                            : '#f59e0b',
                        textTransform: 'uppercase',
                      }}
                    >
                      {u.role || 'citizen'}
                    </span>
                  </td>
                  <td style={tdStyle}>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <select
                      value={u.role || 'citizen'}
                      onChange={(e) => handleChangeRole(u.id, e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text)',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <option value="citizen">Citizen</option>
                      <option value="operator">Operator</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: AUDIT LOGS */}
      {activeTab === 'audits' && (
        <div
          style={{
            background: 'var(--card-bg)',
            borderRadius: '16px',
            border: '1px solid var(--border)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Immutable System Audit Log</h3>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Tracks every operational review, role escalation, and sector change
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}>
                <th style={thStyle}>Action</th>
                <th style={thStyle}>Actor</th>
                <th style={thStyle}>Role</th>
                <th style={thStyle}>Details</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={tdStyle}>
                    <code>{log.action_type}</code>
                  </td>
                  <td style={tdStyle}>{log.actor_name || 'System'}</td>
                  <td style={tdStyle}>
                    <span style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>
                      {log.actor_role}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, maxWidth: '380px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                      {JSON.stringify(log.details)}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE REGION MODAL */}
      {showRegionModal && (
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
          <form
            onSubmit={handleCreateRegion}
            style={{
              background: 'var(--card-bg)',
              color: 'var(--text)',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '500px',
              boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
              border: '1px solid var(--border)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Create New Safety Sector</h3>

            <div>
              <label style={labelStyle}>Sector Name</label>
              <input
                type="text"
                required
                placeholder="e.g. South Metro Hub"
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Unique Sector Code</label>
              <input
                type="text"
                required
                placeholder="e.g. REG-SOUTH"
                value={regionCode}
                onChange={(e) => setRegionCode(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={labelStyle}>Center Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={regionLat}
                  onChange={(e) => setRegionLat(e.target.value)}
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Center Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={regionLng}
                  onChange={(e) => setRegionLng(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Coverage Radius (Kilometers)</label>
              <input
                type="number"
                step="any"
                required
                value={regionRadius}
                onChange={(e) => setRegionRadius(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Description (Optional)</label>
              <input
                type="text"
                placeholder="Coverage boundaries and landmarks..."
                value={regionDesc}
                onChange={(e) => setRegionDesc(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button
                type="button"
                onClick={() => setShowRegionModal(false)}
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
                type="submit"
                disabled={savingRegion}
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
                {savingRegion ? 'Creating…' : 'Create Sector'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGN OPERATOR MODAL */}
      {showAssignModal && (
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
          <form
            onSubmit={handleAssignOperator}
            style={{
              background: 'var(--card-bg)',
              color: 'var(--text)',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
              border: '1px solid var(--border)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Assign Operator to Sector</h3>

            <div>
              <label style={labelStyle}>Select Operator</label>
              <select
                value={assignOperatorId}
                onChange={(e) => setAssignOperatorId(e.target.value)}
                required
                style={inputStyle}
              >
                <option value="">-- Choose Operator --</option>
                {users
                  .filter((u) => u.role === 'operator' || u.role === 'admin')
                  .map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.full_name || op.email} ({op.role})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Select Sector / Region</label>
              <select
                value={assignRegionId}
                onChange={(e) => setAssignRegionId(e.target.value)}
                required
                style={inputStyle}
              >
                <option value="">-- Choose Region --</option>
                {regions.map((reg) => (
                  <option key={reg.id} value={reg.id}>
                    {reg.name} ({reg.code})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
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
                type="submit"
                disabled={savingAssign}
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
                {savingAssign ? 'Assigning…' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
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
  fontSize: '11px',
  fontWeight: 700,
  color: 'var(--text-secondary)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  marginBottom: '6px',
};

const kpiValueStyle = {
  fontSize: '26px',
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
  whiteSpace: 'nowrap',
});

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

const inputStyle = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: '8px',
  border: '1px solid var(--border)',
  background: 'var(--bg-secondary)',
  color: 'var(--text)',
  fontSize: '13px',
};
