import { Data, Effect } from "effect";

class InvalidTunerEndpoint extends Data.TaggedError("InvalidTunerEndpoint")<{
  readonly message: string;
}> {}

// A selected endpoint is immutable for this process; never fall back across hosts.
export function tunerConfig(env: NodeJS.ProcessEnv) {
  const server = env.CIV7_TUNER_HOST;
  const servers = env.CIV7_TUNER_HOSTS;
  const rawPort = env.CIV7_TUNER_PORT ?? "4318";
  const port = Number(rawPort);
  const validPort = /^\d+$/.test(rawPort) && port >= 1 && port <= 65535;
  return {
    // Habitat acquires the dormant socket provider for offline commands too.
    // Only endpoint() admits live reads; never forward an invalid env to acquisition.
    options: { env: {}, ...(validPort && { port }) },
    endpoint: () => {
      if ([server, servers].some((value) => value !== undefined && value !== "127.0.0.1")) {
        return Effect.fail(
          new InvalidTunerEndpoint({
            message:
              "Only 127.0.0.1 is supported for local Tuner. Set CIV7_TUNER_PORT to select a game instance.",
          })
        );
      }
      if (!validPort)
        return Effect.fail(
          new InvalidTunerEndpoint({ message: "CIV7_TUNER_PORT must be a valid port." })
        );
      return Effect.succeed({ host: "127.0.0.1", port });
    },
  };
}

export const tunerConfigForCli = tunerConfig(process.env);
