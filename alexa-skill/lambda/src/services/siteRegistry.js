'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');

const TABLE_NAME = process.env.SITE_REGISTRY_TABLE || 'ur-task-dictation-sites';

const ddbClient = DynamoDBDocumentClient.from(new DynamoDBClient({}));

/**
 * Resuelve qué "site" (planta/cliente) corresponde a este usuario/dispositivo de Alexa.
 * Un dispositivo Echo solo puede operar sobre el site al que un instalador lo haya
 * vinculado explícitamente de antemano (alta manual, no por voz), evitando que
 * cualquiera pueda apuntar un comando de voz a la planta de otro cliente.
 *
 * @param {string} alexaUserId
 * @returns {Promise<{siteId: string, waypointCatalog: object} | null>}
 */
async function resolveSiteForUser(alexaUserId) {
  const result = await ddbClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { alexaUserId },
    })
  );

  if (!result.Item) {
    return null;
  }

  return {
    siteId: result.Item.siteId,
    waypointCatalog: result.Item.waypointCatalog,
  };
}

module.exports = { resolveSiteForUser };
