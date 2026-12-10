export function getPanelAllowedEmails() {
  return String(process.env.PANEL_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isPanelEmailAllowed(email: string) {
  const allowed = getPanelAllowedEmails();
  if (allowed.length === 0) return true;
  return allowed.includes(String(email || '').trim().toLowerCase());
}
