const KW_PROCESSED_PREFIX_ = 'KW_PROCESSED_';
const KW_LAST_CLEANUP_KEY_ = 'KW_LAST_STATE_CLEANUP';

function hasProcessedMessage_(messageId) {
  return Boolean(
    PropertiesService.getScriptProperties().getProperty(KW_PROCESSED_PREFIX_ + messageId)
  );
}

function markMessageProcessed_(messageId) {
  PropertiesService.getScriptProperties().setProperty(
    KW_PROCESSED_PREFIX_ + messageId,
    String(Date.now())
  );
}

function cleanupProcessedState_(retentionDays) {
  const properties = PropertiesService.getScriptProperties();
  const now = Date.now();
  const lastCleanup = Number(properties.getProperty(KW_LAST_CLEANUP_KEY_) || 0);

  if (now - lastCleanup < 24 * 60 * 60 * 1000) return 0;

  const cutoff = now - retentionDays * 24 * 60 * 60 * 1000;
  const allProperties = properties.getProperties();
  const keysToDelete = [];

  Object.keys(allProperties).forEach(function (key) {
    if (!key.startsWith(KW_PROCESSED_PREFIX_)) return;
    if (Number(allProperties[key] || 0) < cutoff) keysToDelete.push(key);
  });

  keysToDelete.forEach(function (key) {
    properties.deleteProperty(key);
  });
  properties.setProperty(KW_LAST_CLEANUP_KEY_, String(now));
  return keysToDelete.length;
}

function writeAudit_(entry, config) {
  const safeEntry = Object.assign({}, entry, {
    email: entry.email ? maskEmail_(entry.email) : ''
  });
  console.log(JSON.stringify(safeEntry));

  if (!config.auditSpreadsheetId) return;

  const spreadsheet = SpreadsheetApp.openById(config.auditSpreadsheetId);
  let sheet = spreadsheet.getSheetByName(config.auditSheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(config.auditSheetName);
    sheet.appendRow([
      'timestamp',
      'status',
      'messageId',
      'email',
      'notificationType',
      'eventName',
      'detail'
    ]);
  }

  sheet.appendRow([
    new Date(),
    entry.status || '',
    entry.messageId || '',
    entry.email || '',
    entry.notificationType || '',
    entry.eventName || '',
    entry.detail || ''
  ]);
}

function maskEmail_(email) {
  const parts = String(email || '').split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const visible = local.length <= 2 ? local.charAt(0) : local.slice(0, 2);
  return visible + '***@' + parts[1];
}
