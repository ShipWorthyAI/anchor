import { z } from "zod/v4";

import { runAppleScript } from "./applescript.ts";

export const AnchorLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative(),
  timestamp: z.coerce.date(),
});

export type AnchorLocation = z.infer<typeof AnchorLocationSchema>;

// Core Location runs only for this capture. Reject cached fixes older than a
// minute so a previous desk's location cannot be attached to the new layout.
const GET_LOCATION_JXA = `
ObjC.import("CoreLocation");
ObjC.import("Foundation");
function captureLocation() {
  var manager = $.CLLocationManager.alloc.init;
  if (manager.authorizationStatus === 1 || manager.authorizationStatus === 2) return null;
  var result = null;
  var finished = false;
  ObjC.registerSubclass({
    name: "AnchorLocationDelegate",
    protocols: ["CLLocationManagerDelegate"],
    methods: {
      "locationManager:didUpdateLocations:": {
        types: ["void", ["id", "id"]],
        implementation: function(manager, locations) {
          var location = locations.lastObject;
          var timestamp = location.timestamp.timeIntervalSince1970 * 1000;
          if (location.horizontalAccuracy < 0 || Math.abs(Date.now() - timestamp) > 60000) return;
          result = {
            latitude: location.coordinate.latitude,
            longitude: location.coordinate.longitude,
            accuracy: location.horizontalAccuracy,
            timestamp: new Date(timestamp).toISOString()
          };
          finished = true;
        }
      },
      "locationManager:didFailWithError:": {
        types: ["void", ["id", "id"]],
        implementation: function(manager, error) {
          // kCLErrorLocationUnknown is transient; allow another fix.
          if (Number(error.code) !== 0) finished = true;
        }
      }
    }
  });
  var delegate = $.AnchorLocationDelegate.alloc.init;
  manager.delegate = delegate;
  manager.desiredAccuracy = 100;
  if (manager.authorizationStatus === 0) manager.requestWhenInUseAuthorization;
  manager.startUpdatingLocation;
  try {
    var deadline = Date.now() + 10000;
    while (!finished && Date.now() < deadline) {
      $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1));
      if (manager.authorizationStatus === 1 || manager.authorizationStatus === 2) break;
    }
  } finally {
    manager.stopUpdatingLocation;
    manager.delegate = null;
  }
  return result;
}
JSON.stringify(captureLocation());
`;

/** Location is optional: denied permission, timeout, and provider errors must not prevent a save. */
export async function getCurrentLocation(): Promise<
  AnchorLocation | undefined
> {
  if (process.platform !== "darwin") {
    return undefined;
  }

  try {
    const output = await runAppleScript(GET_LOCATION_JXA, {
      language: "JavaScript",
      timeoutMs: 12_000,
    });
    const result = AnchorLocationSchema.safeParse(JSON.parse(output));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
