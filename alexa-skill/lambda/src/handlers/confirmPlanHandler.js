'use strict';

const { publishTaskPlan } = require('../services/iotPublisher');

const ConfirmPlanIntentHandler = {
  canHandle(handlerInput) {
    const request = handlerInput.requestEnvelope.request;
    return request.type === 'IntentRequest' && request.intent.name === 'ConfirmPlanIntent';
  },
  async handle(handlerInput) {
    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    const plan = sessionAttributes.pendingPlan;

    if (!plan) {
      const speakOutput = 'No tengo ninguna tarea pendiente de confirmar. Dime primero qué debe hacer el robot.';
      return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
    }

    await publishTaskPlan(plan);
    delete sessionAttributes.pendingPlan;
    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    const speakOutput =
      'Tarea confirmada. La he enviado a la planta; el programa quedará disponible ' +
      'en la carpeta de programas del robot para que se cargue y se ejecute desde el pendant.';
    return handlerInput.responseBuilder.speak(speakOutput).getResponse();
  },
};

module.exports = ConfirmPlanIntentHandler;
