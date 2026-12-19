import type { Metric } from 'web-vitals';

/**
 * Starts reporting Core Web Vitals (CLS, INP, FCP, LCP and TTFB). Loads
 * `web-vitals` only when a callback is given.
 *
 * @param onPerfEntry - Called with each metric as it is measured. When left
 * out, nothing is reported.
 */
const reportWebVitals = (onPerfEntry?: (metric: Metric) => void): void => {
  if (onPerfEntry) {
    import('web-vitals').then(({ onCLS, onINP, onFCP, onLCP, onTTFB }) => {
      onCLS(onPerfEntry);
      onINP(onPerfEntry);
      onFCP(onPerfEntry);
      onLCP(onPerfEntry);
      onTTFB(onPerfEntry);
    });
  }
};

export default reportWebVitals;
