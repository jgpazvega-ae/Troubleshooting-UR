'use strict';

const Alexa = require('ask-sdk-core');

const LaunchRequestHandler = require('./handlers/launchRequestHandler');
const DictateTaskIntentHandler = require('./handlers/dictateTaskHandler');
const ConfirmPlanIntentHandler = require('./handlers/confirmPlanHandler');
const RejectPlanIntentHandler = require('./handlers/rejectPlanHandler');
const {
  HelpIntentHandler,
  CancelAndStopIntentHandler,
  FallbackIntentHandler,
  SessionEndedRequestHandler,
  ErrorHandler,
} = require('./handlers/commonHandlers');

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    DictateTaskIntentHandler,
    ConfirmPlanIntentHandler,
    RejectPlanIntentHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .lambda();
