import { cachePolicy } from "@/config/cache";
import { siteConfig } from "@/config/site";
import { weatherResponse } from "@/lib/weather.mjs";

/**
 * The site's current weather as the /api/weather response. Static hosts have
 * no server (npm run deploy -- firebase sets NEXT_PUBLIC_WEATHER_DIRECT), so
 * there the browser asks the weather service itself, parsed the same way.
 */
export function fetchWeather(signal: AbortSignal): Promise<Response> {
  if (process.env.NEXT_PUBLIC_WEATHER_DIRECT === "1")
    return weatherResponse(
      {
        enabled: siteConfig.features.weather,
        location: siteConfig.location,
        policy: cachePolicy.weather,
        cacheControl: "no-store",
      },
      // The request keeps its own timeout and also stops with the caller.
      (input, init) =>
        fetch(input, {
          ...init,
          signal:
            init?.signal && typeof AbortSignal.any === "function"
              ? AbortSignal.any([init.signal, signal])
              : signal,
        }),
    );
  return fetch("/api/weather", { signal });
}
