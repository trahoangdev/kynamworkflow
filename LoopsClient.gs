const KW_LOOPS_BASE_URL_ = 'https://app.loops.so/api/v1';

function syncRecordToLoops_(record, config) {
  const existing = findLoopsContact_(record.email, config);

  if (existing && (existing.subscribed === false || existing.optInStatus === 'rejected')) {
    return {
      status: 'skipped_opt_out',
      detail: 'Existing Loops contact is unsubscribed or rejected.'
    };
  }

  const payload = buildLoopsPayload_(record, existing, config);

  if (config.dryRun) {
    return {
      status: 'dry_run',
      detail: JSON.stringify(redactLoopsPayload_(payload))
    };
  }

  const response = requestLoops_('/contacts/update', {
    method: 'put',
    payload: payload
  }, config);

  return {
    status: existing ? 'updated' : 'created',
    detail: response.id ? 'Loops contact ID: ' + response.id : 'Loops upsert succeeded.'
  };
}

function findLoopsContact_(email, config) {
  const response = requestLoops_(
    '/contacts/find?email=' + encodeURIComponent(email),
    { method: 'get' },
    config
  );

  if (!Array.isArray(response) || response.length === 0) return null;
  return response[0];
}

function buildLoopsPayload_(record, existing, config) {
  const payload = {
    email: record.email,
    mailingLists: {}
  };

  payload.mailingLists[config.loopsMailingListId] = true;

  if (!existing) payload.source = 'luma';
  if (record.firstName && (!existing || !existing.firstName)) {
    payload.firstName = record.firstName;
  }
  if (record.lastName && (!existing || !existing.lastName)) {
    payload.lastName = record.lastName;
  }
  if (config.loopsUserGroup && (!existing || !existing.userGroup)) {
    payload.userGroup = config.loopsUserGroup;
  }

  // Deliberately do not send `subscribed: true`. Loops documents that doing so
  // would re-subscribe contacts who previously opted out.
  return payload;
}

function requestLoops_(path, request, config) {
  const options = {
    method: request.method,
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + config.loopsApiKey
    },
    muteHttpExceptions: true
  };

  if (request.payload !== undefined) {
    options.payload = JSON.stringify(request.payload);
  }

  let lastError = null;

  for (let attempt = 1; attempt <= config.maxApiAttempts; attempt += 1) {
    let response;

    try {
      response = UrlFetchApp.fetch(KW_LOOPS_BASE_URL_ + path, options);
    } catch (error) {
      lastError = error;
      if (attempt === config.maxApiAttempts) throw lastError;
      Utilities.sleep(Math.pow(2, attempt - 1) * 1000);
      continue;
    }

    const code = response.getResponseCode();
    const text = response.getContentText();

    if (code >= 200 && code < 300) {
      try {
        return text ? JSON.parse(text) : {};
      } catch (error) {
        throw new Error('Loops API returned invalid JSON: ' + text.slice(0, 500));
      }
    }

    const retryable = code === 429 || code >= 500;
    lastError = new Error('Loops API returned HTTP ' + code + ': ' + text.slice(0, 500));
    if (!retryable || attempt === config.maxApiAttempts) throw lastError;

    const headers = response.getHeaders ? response.getHeaders() : {};
    const retryAfterSeconds = Number(headers['Retry-After'] || headers['retry-after'] || 0);
    const delayMs = retryAfterSeconds > 0
      ? retryAfterSeconds * 1000
      : Math.pow(2, attempt - 1) * 1000;
    Utilities.sleep(Math.min(delayMs, 30000));
  }

  throw lastError || new Error('Loops API request failed without an error response.');
}

function redactLoopsPayload_(payload) {
  const copy = JSON.parse(JSON.stringify(payload));
  if (copy.email) copy.email = maskEmail_(copy.email);
  return copy;
}
