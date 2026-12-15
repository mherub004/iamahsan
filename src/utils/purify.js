// Utility to provide DOMPurify sanitisation that works both in the browser and in Node (via JSDOM)

let purifier = null;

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
  return purifier.sanitize(html);
}
