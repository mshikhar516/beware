import React from 'react';
import SOSButton from '../components/sos/SOSButton';
import LiveTracking from '../components/sos/LiveTracking';
import NearbyEmergencyServices from '../components/sos/NearbyEmergencyServices';
import CommunityHelpNetwork from '../components/sos/CommunityHelpNetwork';

const services = [
  { icon: '🚨', title: 'All emergencies', number: '112', detail: 'India’s integrated emergency response number for police, fire, ambulance and other urgent assistance.', color: '#dc2626' },
  { icon: '👮', title: 'Police', number: '112', detail: 'For immediate police assistance, call the national emergency number 112.', color: '#2563eb' },
  { icon: '🚑', title: 'Ambulance', number: '102', detail: 'National Ambulance Service. Availability and routing are managed by state services; use 112 for urgent emergencies if unsure.', color: '#16a34a' },
  { icon: '👩', title: 'Women’s helpline', number: '181', detail: '24-hour women’s helpline for support, information and referral to emergency services.', color: '#9333ea' },
];

export default function SOS() {
  const card = { background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 18, padding: 22, color: 'var(--text)' };
  return (
    <div style={{ minHeight: '100vh', overflowY: 'auto', padding: '24px 18px 150px', background: 'var(--bg)', color: 'var(--text)', maxWidth: 1050, margin: '0 auto' }}>
      <header style={{ textAlign: 'center', marginBottom: 28 }}>
        <h1 style={{ fontSize: 'clamp(28px,5vw,40px)', fontWeight: 800, marginBottom: 8 }}>🚨 Emergency Center</h1>
        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>Emergency contacts, nearby facilities and location sharing</p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
        <section style={{ ...card, textAlign: 'center' }}>
          <h2>🚨 Emergency SOS</h2>
          <div style={{ display: 'flex', justifyContent: 'center', margin: '20px 0' }}><SOSButton /></div>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Activates SOS mode and prepares your current location for sharing. It does not automatically dispatch police or an ambulance.</p>
          <a href="tel:112" style={{ display: 'inline-block', marginTop: 8, background: '#dc2626', color: '#fff', padding: '10px 18px', borderRadius: 10, fontWeight: 700, textDecoration: 'none' }}>Call emergency number 112</a>
        </section>
        <section style={{ ...card, textAlign: 'center' }}>
          <h2>📍 Live Location</h2>
          <LiveTracking />
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 0 }}>Share your current or live location with someone you trust.</p>
        </section>
      </div>

      <section style={{ marginTop: 28 }}>
        <h2 style={{ marginBottom: 12 }}>Emergency helplines in India</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
          {services.map((service) => (
            <article key={service.number + service.title} style={{ ...card, borderTop: `4px solid ${service.color}` }}>
              <div style={{ fontSize: 28 }}>{service.icon}</div>
              <h3 style={{ margin: '8px 0 4px' }}>{service.title}</h3>
              <div style={{ fontSize: 26, fontWeight: 800, color: service.color }}>{service.number}</div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, minHeight: 56 }}>{service.detail}</p>
              <a href={`tel:${service.number}`} style={{ display: 'inline-block', color: '#fff', background: service.color, padding: '9px 14px', borderRadius: 9, textDecoration: 'none', fontWeight: 700 }}>Call {service.number}</a>
            </article>
          ))}
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 12, marginTop: 10 }}>Calling links work on supported phones and devices with a configured calling app. On desktop, use your phone to place the call. In a real emergency in India, 112 is the primary all-emergency number.</p>
      </section>

      <NearbyEmergencyServices />
      <CommunityHelpNetwork />
    </div>
  );
}
