'use strict';

const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return handlerInput.requestEnvelope.request.type === 'LaunchRequest';
  },
  handle(handlerInput) {
    const speakOutput =
      'Control de tareas listo. Dime qué tarea debe realizar el robot, ' +
      'por ejemplo: coge la pieza del bin A y déjala en la caja 3.';
    return handlerInput.responseBuilder.speak(speakOutput).reprompt(speakOutput).getResponse();
  },
};

module.exports = LaunchRequestHandler;
