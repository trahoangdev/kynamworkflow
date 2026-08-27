function processLumaRegistrations() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    console.log('Skip: another Luma sync execution is still running.');
    return { status: 'locked' };
  }

  const startedAt = Date.now();
  const stats = {
    discovered: 0,
    created: 0,
    updated: 0,
    skippedProcessed: 0,
    skippedDuplicate: 0,
    skippedOptOut: 0,
    skippedInvalid: 0,
    dryRun: 0,
    failed: 0
  };

  try {
    const config = getConfig_();
    validateConfig_(config);
    cleanupProcessedState_(config.processedRetentionDays);

    const records = collectLumaRecords_(config, stats);
    const seenThisRun = {};

    records.forEach(function (record) {
      const dedupKey = [
        record.email,
        record.notificationType,
        String(record.eventName || '').toLowerCase()
      ].join('|');

      if (seenThisRun[dedupKey]) {
        stats.skippedDuplicate += 1;
        if (!config.dryRun) markMessageProcessed_(record.messageId);
        return;
      }
      seenThisRun[dedupKey] = true;

      if (!record.email) {
        stats.skippedInvalid += 1;
        writeAudit_({
          status: 'skipped_invalid',
          messageId: record.messageId,
          email: '',
          notificationType: record.notificationType,
          eventName: record.eventName,
          detail: 'No registrant email found in Reply-To.'
        }, config);
        return;
      }

      try {
        const result = syncRecordToLoops_(record, config);

        if (result.status === 'created') stats.created += 1;
        else if (result.status === 'updated') stats.updated += 1;
        else if (result.status === 'skipped_opt_out') stats.skippedOptOut += 1;
        else if (result.status === 'dry_run') stats.dryRun += 1;

        writeAudit_({
          status: result.status,
          messageId: record.messageId,
          email: record.email,
          notificationType: record.notificationType,
          eventName: record.eventName,
          detail: result.detail
        }, config);

        if (!config.dryRun) markMessageProcessed_(record.messageId);
      } catch (error) {
        stats.failed += 1;
        writeAudit_({
          status: 'failed',
          messageId: record.messageId,
          email: record.email,
          notificationType: record.notificationType,
          eventName: record.eventName,
          detail: String(error && error.message ? error.message : error)
        }, config);
      }
    });

    const summary = {
      status: stats.failed ? 'completed_with_errors' : 'completed',
      dryRun: config.dryRun,
      durationMs: Date.now() - startedAt,
      stats: stats
    };
    console.log(JSON.stringify(summary));
    return summary;
  } finally {
    lock.releaseLock();
  }
}

function collectLumaRecords_(config, stats) {
  const cutoff = new Date(Date.now() - config.lookbackHours * 60 * 60 * 1000);
  const recordsByMessageId = {};

  buildGmailQueries_(config).forEach(function (query) {
    let start = 0;

    while (start < config.maxThreadsPerQuery) {
      const count = Math.min(
        config.threadBatchSize,
        config.maxThreadsPerQuery - start
      );
      const threads = GmailApp.search(query, start, count);
      if (!threads.length) break;

      threads.forEach(function (thread) {
        thread.getMessages().forEach(function (message) {
          const messageId = String(message.getId());
          if (recordsByMessageId[messageId]) return;
          if (message.getDate() < cutoff) return;

          if (hasProcessedMessage_(messageId)) {
            stats.skippedProcessed += 1;
            return;
          }

          const record = parseLumaMessage_(message, config);
          if (!record) return;

          recordsByMessageId[messageId] = record;
          stats.discovered += 1;
        });
      });

      start += threads.length;
      if (threads.length < count) break;
    }
  });

  return Object.keys(recordsByMessageId)
    .map(function (messageId) { return recordsByMessageId[messageId]; })
    .sort(function (left, right) {
      return left.receivedAt.getTime() - right.receivedAt.getTime();
    });
}

function setupKynamWorkflow() {
  const config = getConfig_();
  validateConfig_(config);

  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'processLumaRegistrations') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('processLumaRegistrations')
    .timeBased()
    .everyMinutes(config.triggerMinutes)
    .create();

  console.log(
    'Created processLumaRegistrations trigger: every ' +
      config.triggerMinutes + ' minute(s). DRY_RUN=' + config.dryRun
  );
}

function previewLatestLumaEmails() {
  const config = getConfig_();
  validateConfig_(config, { allowMissingLoopsCredentials: true });
  const previewConfig = Object.assign({}, config, {
    maxThreadsPerQuery: Math.min(config.maxThreadsPerQuery, 20)
  });
  const stats = { discovered: 0, skippedProcessed: 0 };
  const records = collectLumaRecords_(previewConfig, stats);

  const preview = records.slice(-20).map(function (record) {
    return {
      messageId: record.messageId,
      receivedAt: record.receivedAt,
      notificationType: record.notificationType,
      eventName: record.eventName,
      email: maskEmail_(record.email),
      fullName: record.fullName
    };
  });

  console.log(JSON.stringify(preview, null, 2));
  return preview;
}
