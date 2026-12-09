# 🛡️ BeWare – Navigate with Confidence

BeWare is a Progressive Web App that helps people navigate safely by crowdsourcing danger zones, avoiding unsafe areas & traffic congestion, and providing emergency SOS features.

## 🚀 Features
- 🗺️ **Interactive Map** – Real-time danger zone visualization
- 📍 **Tap to Report** – Report unsafe areas with type, description & timestamp
- 🛤️ **Safe Route Generation** – Routes actively avoid danger zones & traffic
- 🚦 **Live Traffic Density** – Toggle traffic overlay & factor congestion into safety score
- 🆘 **One-Tap SOS** – Instant emergency alert with live Google Maps link
- 💬 **Community Forum** – Discuss & rate reported zones
- ✅ **Community Confirmations** – Verify legitimacy of reports
- ⭐ **Average Ratings** – Zone ratings calculated from community discussions
- ⏳ **Auto-Delete** – Reports older than 24 hours automatically removed
- 🌓 **Dark/Light Theme** – Full theme toggle with dark map tiles
- 📱 **Installable PWA** – Works offline, mobile-responsive

## 🛠️ Tech Stack
- **Frontend:** React 18, Vite 5, Leaflet, React-Leaflet
- **Backend/Database:** LocalStorage (Offline Standalone Demo)
- **Routing:** OSRM (Open Source Routing Machine)
- **Traffic:** Mapbox Traffic Tiles (free tier)
- **Geocoding:** Nominatim (OpenStreetMap)
- **Icons:** Font Awesome (inline SVGs)
- **PWA:** vite-plugin-pwa
- **Notifications:** React Hot Toast

## 👤 Author
- **Shikhar Mittal**

## 📄 License
This project is licensed under the MIT License.

---

## Local development

1. Install Node.js (LTS).
2. Run `npm install`.
3. Run `npm run dev`.

Incident reports, community discussions, and volunteer availability are stored in
this browser's local storage in standalone local demo mode.

The default map uses OpenStreetMap standard tiles in both light and dark themes to avoid
the CARTO API-key watermark. Follow the OpenStreetMap tile usage policy:
https://operations.osmfoundation.org/policies/tiles/

## Emergency and reporting notes

- The Emergency Center displays India helpline information and uses `tel:` links. Calling links require a phone or a device with a calling application configured.
- Nearby police stations, hospitals, clinics, medical centres and ambulance stations are looked up around the browser's current GPS location using OpenStreetMap Overpass data. This is a community map directory, not an official live availability feed; a listing does not mean a facility has been contacted or is open.
- SOS activates the app's local SOS state, obtains a fresh GPS location and prepares a shareable location message. It does **not** automatically dispatch police/ambulance or send an SMS. The user must place the emergency call or share the message. Official emergency dispatch in India is reached through 112.
- The Community Reports page includes a report button that uses the current GPS position. Users can also tap a point on the Map page to report a different location. In local demo mode, reports are stored in the browser's local storage.
