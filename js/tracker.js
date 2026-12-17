import { ANALYTICS_ENDPOINT } from './analytics-config.js';

const CONSENT_KEY = 'kitapdf_analytics_consent_v1';
const allowedEvents = new Set(['app_launched', 'tool_used', 'tool_success', 'tool_error']);

export function createAnalyticsTracker({
  endpoint = ANALYTICS_ENDPOINT,
  storage = () => globalThis.localStorage,
  fetchRequest = (...args) => globalThis.fetch(...args),
  userAgent = () => globalThis.navigator?.userAgent || '',
  version = '6.0.0'
} = {}) {
  function getConsent() {
    return storage().getItem(CONSENT_KEY);
  }

  function isConfigured() {
    try {
      return new URL(endpoint).protocol === 'https:';
    } catch {
      return false;
    }
  }

  function trackEvent(eventName, toolName = '-') {
    if (!isConfigured() || getConsent() !== 'granted' || !allowedEvents.has(eventName)) return;

    const agent = userAgent();
    const os = agent.includes('Win')
      ? 'Windows'
      : agent.includes('Mac')
        ? 'MacOS'
        : agent.includes('Linux')
          ? 'Linux'
          : 'Unknown';
    const tool = /^[a-z0-9-]{1,48}$/.test(toolName) ? toolName : '-';
    const payload = { event: eventName, tool, os, version };

    Promise.resolve()
      .then(() => fetchRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }
      }))
      .catch(() => {});
  }

  function setConsent(consent) {
    if (consent !== 'granted' && consent !== 'denied') {
      throw new Error('Choose whether to allow optional analytics.');
    }
    storage().setItem(CONSENT_KEY, consent);
    if (consent === 'granted') trackEvent('app_launched');
  }

  return { getConsent, isConfigured, setConsent, trackEvent };
}

const analytics = createAnalyticsTracker();
export const getAnalyticsConsent = analytics.getConsent;
export const isAnalyticsConfigured = analytics.isConfigured;
export const setAnalyticsConsent = analytics.setConsent;
export const trackEvent = analytics.trackEvent;
