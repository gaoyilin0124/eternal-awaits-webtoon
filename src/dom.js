// Tiny DOM helpers.

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {Record<string, string>} [attrs]
 * @returns {HTMLElement}
 */
export function el(tag, className = '', attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

/** Dashed dev outline naming an expected file. */
export function missingOutline(path, className = '') {
  const box = el('div', `missing-outline ${className}`.trim());
  box.textContent = path;
  return box;
}

/** Set a style property only when the value changed (avoids redundant style writes). */
export function setStyle(node, prop, value) {
  if (node.style.getPropertyValue(prop) !== value) node.style.setProperty(prop, value);
}
