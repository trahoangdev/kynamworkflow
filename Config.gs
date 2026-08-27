const KW_DEFAULTS_ = Object.freeze({
  lookbackHours: 48,
  processedRetentionDays: 30,
  maxThreadsPerQuery: 500,
  threadBatchSize: 50,
  triggerMinutes: 15,
  includeLumaFollowers: false,
  dryRun: true,
  maxApiAttempts: 3,
  auditSpreadsheetId: '',
  auditSheetName: 'Sync log',
  loopsUserGroup: ''
});

function getConfig_() {
  const properties = PropertiesService.getScriptProperties();

  return {
    loopsApiKey: properties.getProperty('LOOPS_API_KEY') || '',
    loopsMailingListId: properties.getProperty('LOOPS_MAILING_LIST_ID') || '',
    loopsUserGroup: properties.getProperty('LOOPS_USER_GROUP') || KW_DEFAULTS_.loopsUserGroup,
    lookbackHours: getNumberProperty_(properties, 'LOOKBACK_HOURS', KW_DEFAULTS_.lookbackHours),
    processedRetentionDays: getNumberProperty_(
      properties,
      'PROCESSED_RETENTION_DAYS',
      KW_DEFAULTS_.processedRetentionDays
    ),
    maxThreadsPerQuery: getNumberProperty_(
      properties,
      'MAX_THREADS_PER_QUERY',
      KW_DEFAULTS_.maxThreadsPerQuery
    ),
    threadBatchSize: getNumberProperty_(
      properties,
      'THREAD_BATCH_SIZE',
      KW_DEFAULTS_.threadBatchSize
    ),
    triggerMinutes: getNumberProperty_(
      properties,
      'TRIGGER_MINUTES',
      KW_DEFAULTS_.triggerMinutes
    ),
    includeLumaFollowers: getBooleanProperty_(
      properties,
      'INCLUDE_LUMA_FOLLOWERS',
      KW_DEFAULTS_.includeLumaFollowers
    ),
    dryRun: getBooleanProperty_(properties, 'DRY_RUN', KW_DEFAULTS_.dryRun),
    maxApiAttempts: getNumberProperty_(
      properties,
      'MAX_API_ATTEMPTS',
      KW_DEFAULTS_.maxApiAttempts
    ),
    auditSpreadsheetId:
      properties.getProperty('AUDIT_SPREADSHEET_ID') || KW_DEFAULTS_.auditSpreadsheetId,
    auditSheetName: properties.getProperty('AUDIT_SHEET_NAME') || KW_DEFAULTS_.auditSheetName
  };
}

function validateConfig_(config, options) {
  const settings = options || {};
  const errors = [];

  if (!settings.allowMissingLoopsCredentials && !config.loopsApiKey) {
    errors.push('Missing Script Property: LOOPS_API_KEY');
  }

  if (!settings.allowMissingLoopsCredentials && !config.loopsMailingListId) {
    errors.push('Missing Script Property: LOOPS_MAILING_LIST_ID');
  }

  if (config.lookbackHours < 1) errors.push('LOOKBACK_HOURS must be at least 1.');
  if (config.processedRetentionDays < 1) {
    errors.push('PROCESSED_RETENTION_DAYS must be at least 1.');
  }
  if (config.threadBatchSize < 1 || config.threadBatchSize > 500) {
    errors.push('THREAD_BATCH_SIZE must be between 1 and 500.');
  }
  if (config.maxThreadsPerQuery < config.threadBatchSize) {
    errors.push('MAX_THREADS_PER_QUERY must be greater than or equal to THREAD_BATCH_SIZE.');
  }
  if (![1, 5, 10, 15, 30].includes(config.triggerMinutes)) {
    errors.push('TRIGGER_MINUTES must be one of: 1, 5, 10, 15, 30.');
  }
  if (config.maxApiAttempts < 1 || config.maxApiAttempts > 5) {
    errors.push('MAX_API_ATTEMPTS must be between 1 and 5.');
  }

  if (errors.length) {
    throw new Error('Configuration error:\n- ' + errors.join('\n- '));
  }
}

function getNumberProperty_(properties, key, fallback) {
  const raw = properties.getProperty(key);
  if (raw === null || raw === '') return fallback;

  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function getBooleanProperty_(properties, key, fallback) {
  const raw = properties.getProperty(key);
  if (raw === null || raw === '') return fallback;
  return String(raw).toLowerCase() === 'true';
}
