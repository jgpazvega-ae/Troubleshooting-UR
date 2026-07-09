'use strict';

const { resolveSiteForUser } = require('../services/siteRegistry');
const { planTask, TaskPlanValidationError } = require('../services/taskPlanner');

const DictateTaskIntentHandler = {
  canHandle(handlerInput) {
    const request = handlerInput.requestEnvelope.request;
    return request.type === 'IntentRequest' && request.intent.name === 'DictateTaskIntent';
  },
  async handle(handlerInput) {
    const utterance = handlerInput.requestEnvelope.request.intent.slots.TaskDescription.value;
    const alexaUserId = handlerInput.requestEnvelope.session.user.userId;

    const site = await resolveSiteForUser(alexaUserId);
    if (!site) {
      const speakOutput =
        'Este dispositivo todavía no está vinculado a ninguna planta. ' +
        'Pide a tu instalador que lo dé de alta antes de dictar tareas.';
      return handlerInput.responseBuilder.speak(speakOutput).getResponse();
    }

    let result;
    try {
      result = await planTask(utterance, site.waypointCatalog, site.siteId);
    } catch (err) {
      if (err instanceof TaskPlanValidationError) {
        const speakOutput =
          'No he podido generar un plan seguro para esa orden. ' +
          '¿Puedes repetirla usando los nombres de posiciones que ya conoce el robot?';
        return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
      }
      throw err;
    }

    if (result.rejected) {
      const speakOutput = `No puedo hacer eso todavía: ${result.reason}`;
      return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
    }

    const sessionAttributes = handlerInput.attributesManager.getSessionAttributes();
    sessionAttributes.pendingPlan = result.plan;
    handlerInput.attributesManager.setSessionAttributes(sessionAttributes);

    const speakOutput = `${result.summaryForOperator} ¿Confirmas esta tarea?`;
    return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
  },
};

module.exports = DictateTaskIntentHandler;
