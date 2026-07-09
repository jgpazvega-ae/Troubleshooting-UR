'use strict';

const RejectPlanIntentHandler = {
  canHandle(handlerInput) {
    const request = handlerInput.requestEnvelope.request;
    return request.type === 'IntentRequest' && request.intent.name === 'RejectPlanIntent';
  },
  handle(handlerInput) {
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    delete sessionAttributes.pendingPlan;
    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    const speakOutput = 'De acuerdo, descarto esa tarea. Dime qué debe hacer el robot en su lugar.';
    return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
  },
};

module.exports = RejectPlanIntentHandler;
