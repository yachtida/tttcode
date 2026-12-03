import * as Context from "effect/Context";
import * as Effect from "effect/Effect";

export interface TelemetryOwner {
  readonly kind: "user" | "organization";
  readonly id: string;
}

/**
 * TTTCode does not collect or transmit product analytics. This service remains only as a
 * compatibility boundary for older call sites; every operation is a local no-op.
 */
export class AnalyticsService extends Context.Service<
  AnalyticsService,
  {
    readonly record: (
      event: string,
      properties?: Readonly<Record<string, unknown>>,
      options?: { readonly anonymous?: boolean },
    ) => Effect.Effect<boolean>;
    readonly flush: Effect.Effect<void>;
    readonly recordOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void>;
  }
>()("t3/telemetry/AnalyticsService") {}
