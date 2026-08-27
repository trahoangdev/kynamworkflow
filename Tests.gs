function runUnitTests() {
  const tests = [
    function extractsPlainEmail() {
      assertEqual_('person@example.com', extractEmailAddress_('person@example.com'));
    },
    function extractsEmailFromHeader() {
      assertEqual_(
        'person@example.com',
        extractEmailAddress_('Example Person <Person@Example.com>')
      );
    },
    function parsesRegistrationType() {
      assertEqual_('registration', getNotificationType_('New registration for Demo Event'));
    },
    function parsesBothInvitationSubjects() {
      assertEqual_(
        'invitation_accepted',
        getNotificationType_('Invitation accepted to Demo Event')
      );
      assertEqual_(
        'invitation_accepted',
        getNotificationType_('Invite accepted to Demo Event')
      );
    },
    function parsesEventName() {
      assertEqual_(
        'Product Engineering Workshop',
        extractEventName_(
          'New registration for Product Engineering Workshop',
          'registration'
        )
      );
    },
    function parsesBodyName() {
      assertEqual_(
        'Nguyen Van An',
        extractNameFromBody_('Nguyen Van An has registered for Demo Event')
      );
    },
    function parsesCompleteRegistrationMessage() {
      const message = {
        getId: function () { return 'gmail-message-1'; },
        getDate: function () { return new Date('2026-08-27T01:00:00Z'); },
        getSubject: function () { return 'New registration for Demo Event'; },
        getFrom: function () { return 'Luma <support@luma.com>'; },
        getReplyTo: function () { return 'Nguyen Van An <an@example.com>'; },
        getPlainBody: function () { return 'Nguyen Van An has registered for Demo Event'; }
      };
      const record = parseLumaMessage_(message, { includeLumaFollowers: false });

      assertEqual_('gmail-message-1', record.messageId);
      assertEqual_('an@example.com', record.email);
      assertEqual_('Nguyen', record.firstName);
      assertEqual_('Van An', record.lastName);
      assertEqual_('Demo Event', record.eventName);
      assertEqual_('registration', record.notificationType);
    },
    function rejectsFollowersWhenDisabled() {
      const message = {
        getId: function () { return 'gmail-message-2'; },
        getDate: function () { return new Date('2026-08-27T01:00:00Z'); },
        getSubject: function () { return 'New Follower for Demo Calendar'; },
        getFrom: function () { return 'Luma <noreply@luma-mail.com>'; },
        getReplyTo: function () { return 'Follower <follower@example.com>'; },
        getPlainBody: function () { return 'Follower (follower@example.com) has just followed'; }
      };

      assertEqual_(null, parseLumaMessage_(message, { includeLumaFollowers: false }));
    },
    function buildsLookbackQueryFromHours() {
      const queries = buildGmailQueries_({
        lookbackHours: 200,
        includeLumaFollowers: false
      });
      assertTrue_(queries[0].indexOf('newer_than:9d') >= 0, queries[0]);
    },
    function excludesFollowersByDefault() {
      const queries = buildGmailQueries_({
        lookbackHours: 48,
        includeLumaFollowers: false
      });
      assertEqual_(1, queries.length);
    },
    function payloadNeverForcesSubscription() {
      const payload = buildLoopsPayload_(
        {
          email: 'person@example.com',
          firstName: 'Example',
          lastName: 'Person'
        },
        null,
        {
          loopsMailingListId: 'list_123',
          loopsUserGroup: ''
        }
      );
      assertTrue_(!Object.prototype.hasOwnProperty.call(payload, 'subscribed'));
      assertEqual_(true, payload.mailingLists.list_123);
    },
    function preservesExistingProfileData() {
      const payload = buildLoopsPayload_(
        {
          email: 'person@example.com',
          firstName: 'New',
          lastName: 'Name'
        },
        {
          firstName: 'Existing',
          lastName: 'Contact',
          userGroup: 'partner'
        },
        {
          loopsMailingListId: 'list_123',
          loopsUserGroup: 'luma'
        }
      );
      assertTrue_(!Object.prototype.hasOwnProperty.call(payload, 'firstName'));
      assertTrue_(!Object.prototype.hasOwnProperty.call(payload, 'lastName'));
      assertTrue_(!Object.prototype.hasOwnProperty.call(payload, 'userGroup'));
      assertTrue_(!Object.prototype.hasOwnProperty.call(payload, 'source'));
    }
  ];

  const results = [];
  tests.forEach(function (test) {
    test();
    results.push({ name: test.name, status: 'passed' });
  });

  console.log(JSON.stringify(results, null, 2));
  return results;
}

function assertEqual_(expected, actual) {
  if (expected !== actual) {
    throw new Error('Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
  }
}

function assertTrue_(condition, detail) {
  if (!condition) throw new Error('Expected condition to be true. ' + (detail || ''));
}
