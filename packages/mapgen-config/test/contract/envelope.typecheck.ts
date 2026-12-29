import type { MapConfigEnvelope, MapConfigEnvelopeWire } from "../../src/index.js";

declare const snapshot: MapConfigEnvelope;
declare const wire: MapConfigEnvelopeWire;

// @ts-expect-error Admitted snapshots retain the canonical file identity.
snapshot.id = "other";
// @ts-expect-error The payload is immutable, not only the envelope.
snapshot.config.value = 42;

wire.id = "other";
wire.config.value = [42, { nested: null }];
// @ts-expect-error A file cannot carry executable code.
wire.config.value = () => 42;
