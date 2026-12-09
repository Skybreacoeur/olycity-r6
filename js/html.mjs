// Échappement HTML partagé par les rendus.
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ENT[c]);

/** N'autorise que les liens https (sinon chaîne vide). */
export const safeUrl = v => (typeof v === 'string' && /^https:\/\/\S+$/.test(v) ? v : '');
