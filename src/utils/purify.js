// Utility to provide DOMPurify sanitisation that works both in the browser and in Node (via JSDOM)

let purifier = null;

const MAX_HTML_SIZE = 200 * 1024; // 200 KB limit

export function sanitize(html) {
  if (!purifier) {
    // Determine environment
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      // Browser environment – use global window
      const createDOMPurify = require('dompurify');
      purifier = createDOMPurify(window);
    } else {
      // Node environment – create a JSDOM window
      const { JSDOM } = require('jsdom');
      const { window } = new JSDOM('');
      const createDOMPurify = require('dompurify');
      purifier = createDOMPurify(window);
    }
  }
  // Guard against excessively large HTML payloads that could cause DoS.
  if (typeof html === 'string' && html.length > MAX_HTML_SIZE) {
    console.warn(`HTML payload size (${html.length} bytes) exceeds safe limit; truncating to ${MAX_HTML_SIZE} bytes.`);
    html = html.slice(0, MAX_HTML_SIZE);
  }
  return purifier.sanitize(html);
}
