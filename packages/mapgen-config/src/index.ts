export type {
  DeepReadonly,
  JsonWireObject,
  JsonWireValue,
  MapConfigEnvelope,
  MapConfigEnvelopeWire,
  MapConfigId,
} from "./map-config-envelope.js";
export {
  freezeSnapshot,
  isMapConfigEnvelope,
  isMapConfigId,
  isPortableJsonValue,
  jsonWireObjectSchema,
  jsonWireValueSchema,
  MAP_CONFIG_ID_MAX_LENGTH,
  MAP_CONFIG_ID_PATTERN,
  mapConfigEnvelopeSchema,
  mapConfigIdSchema,
  serializeMapConfigEnvelope,
  snapshotMapConfigEnvelope,
  snapshotPortableJsonValue,
} from "./map-config-envelope.js";
