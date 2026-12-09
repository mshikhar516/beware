export const emergencyService = {
  async triggerSOS(location) {
    if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 500]);
    // This activates local SOS mode and creates a shareable tracking URL.
    // It does not contact police, ambulance services or trusted contacts by itself.
    const trackingLink = generateTrackingLink(location);
    return trackingLink;
  }
};

function generateTrackingLink(location) {
  const base = window.location.origin;
  return `${base}/track?lat=${location.lat}&lng=${location.lng}`;
}
