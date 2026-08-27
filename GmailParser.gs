const KW_LUMA_SUPPORT_SENDER_ = 'support@luma.com';
const KW_LUMA_MAIL_SENDER_ = 'noreply@luma-mail.com';

function buildGmailQueries_(config) {
  const days = Math.max(1, Math.ceil(config.lookbackHours / 24));
  const queries = [
    'from:' + KW_LUMA_SUPPORT_SENDER_ +
      ' (subject:"New registration for" OR subject:"Invitation accepted to"' +
      ' OR subject:"Invite accepted to") newer_than:' + days + 'd'
  ];

  if (config.includeLumaFollowers) {
    queries.push(
      'from:' + KW_LUMA_MAIL_SENDER_ +
        ' subject:"New Follower for" newer_than:' + days + 'd'
    );
  }

  return queries;
}

function parseLumaMessage_(message, config) {
  const subject = String(message.getSubject() || '').trim();
  const fromEmail = extractEmailAddress_(message.getFrom());
  const notificationType = getNotificationType_(subject);

  if (!isAllowedNotification_(fromEmail, notificationType, config)) return null;

  const replyToHeader = message.getReplyTo() || '';
  const email = extractEmailAddress_(replyToHeader);
  const body = String(message.getPlainBody() || '');
  const bodyName = extractNameFromBody_(body);
  const replyToName = extractDisplayName_(replyToHeader);
  const fullName = cleanName_(bodyName || replyToName || '');
  const name = splitName_(fullName);

  return {
    messageId: String(message.getId()),
    receivedAt: message.getDate(),
    subject: subject,
    notificationType: notificationType,
    eventName: extractEventName_(subject, notificationType),
    email: email,
    firstName: name.firstName,
    lastName: name.lastName,
    fullName: fullName
  };
}

function getNotificationType_(subject) {
  if (/^New registration for\b/i.test(subject)) return 'registration';
  if (/^(Invitation accepted to|Invite accepted to)\b/i.test(subject)) {
    return 'invitation_accepted';
  }
  if (/^New Follower for\b/i.test(subject)) return 'follower';
  return '';
}

function isAllowedNotification_(fromEmail, notificationType, config) {
  if (!notificationType) return false;

  if (notificationType === 'follower') {
    return config.includeLumaFollowers && fromEmail === KW_LUMA_MAIL_SENDER_;
  }

  return fromEmail === KW_LUMA_SUPPORT_SENDER_;
}

function extractEventName_(subject, notificationType) {
  const prefixes = {
    registration: /^New registration for\s*/i,
    invitation_accepted: /^(?:Invitation accepted to|Invite accepted to)\s*/i,
    follower: /^New Follower for\s*/i
  };
  const prefix = prefixes[notificationType];
  return prefix ? String(subject).replace(prefix, '').trim() : '';
}

function extractNameFromBody_(body) {
  const patterns = [
    /^([^\r\n]+?)\s+has registered for\b/im,
    /^([^\r\n]+?)\r?\nregistered for\b/im,
    /^([^\r\n]+?)\r?\naccepted\b/im,
    /^([^\r\n]+?)\s+accepted\s+(?:your|the)\s+invit/im,
    /^([^\r\n]+?)(?:\s+\([^)]+\))?\s+has just followed\b/im
  ];

  for (let index = 0; index < patterns.length; index += 1) {
    const match = String(body || '').match(patterns[index]);
    if (match) return match[1];
  }

  return '';
}

function extractEmailAddress_(header) {
  const match = String(header || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0].trim().toLowerCase() : '';
}

function extractDisplayName_(header) {
  const raw = String(header || '').trim();
  const angleIndex = raw.indexOf('<');
  if (angleIndex <= 0) return '';
  return raw.slice(0, angleIndex).replace(/^['"]|['"]$/g, '').trim();
}

function cleanName_(raw) {
  return String(raw || '')
    .replace(/\s+https?:\/\/.*$/i, '')
    .replace(/\s+\([^)]*@[^)]*\)\s*$/i, '')
    .replace(/^[\s'"<>]+|[\s'"<>:;,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitName_(fullName) {
  const parts = String(fullName || '').split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ')
  };
}
