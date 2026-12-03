import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatForecast,
  formatPlaces,
  formatBusArrivals,
  haversineMetres,
} from "../src/tools.js";

test("formatForecast picks the requested area", () => {
  const payload = {
    data: {
      items: [
        {
          valid_period: { text: "12 pm to 2 pm" },
          forecasts: [
            { area: "Geylang", forecast: "Fair" },
            { area: "Kallang", forecast: "Light Rain" },
          ],
        },
      ],
    },
  };

  assert.deepEqual(formatForecast(payload, "Kallang"), {
    area: "Kallang",
    forecast: "Light Rain",
    valid_period: "12 pm to 2 pm",
  });
});

test("formatBusArrivals converts durations to whole minutes", () => {
  const payload = {
    services: [
      {
        no: "13",
        next: { duration_ms: 100_798 },
        subsequent: { duration_ms: 1_210_000 },
      },
      { no: "107M", next: { duration_ms: 30_000 }, subsequent: null },
    ],
  };

  assert.deepEqual(formatBusArrivals(payload, "07371"), {
    stop_code: "07371",
    services: [
      { service: "13", next_min: 2, subsequent_min: 20 },
      { service: "107M", next_min: 1, subsequent_min: null },
    ],
  });
});

test("haversineMetres measures CT Hub 2 to Lavender MRT at about 500 m", () => {
  const ctHub2 = { latitude: 1.3115, longitude: 103.8615 };
  const lavenderMrt = { latitude: 1.3073, longitude: 103.8631 };
  const distance = haversineMetres(ctHub2, lavenderMrt);
  assert.ok(distance > 400 && distance < 550, `got ${distance}`);
});

test("formatForecast handles an item with no forecasts", () => {
  const payload = { data: { items: [{ valid_period: { text: "12 pm to 2 pm" } }] } };
  assert.deepEqual(formatForecast(payload, "Kallang"), {
    area: "Kallang",
    forecast: "Unknown",
    valid_period: "12 pm to 2 pm",
  });
});

test("formatPlaces reports open_now, sorts nearest first and skips places without a location", () => {
  const origin = { latitude: 1.3115, longitude: 103.8615 };
  const places = [
    {
      displayName: { text: "Far" },
      rating: 4.1,
      location: { latitude: 1.3073, longitude: 103.8631 },
      currentOpeningHours: { openNow: false },
    },
    { displayName: { text: "No location" }, rating: 5 },
    {
      displayName: { text: "Near" },
      location: { latitude: 1.3116, longitude: 103.8616 },
      currentOpeningHours: { openNow: true },
    },
    { location: { latitude: 1.31, longitude: 103.86 } },
  ];

  const result = formatPlaces(places, origin);
  assert.deepEqual(
    result.map(({ name, rating, open_now }) => ({ name, rating, open_now })),
    [
      { name: "Near", rating: null, open_now: true },
      { name: "Unnamed", rating: null, open_now: null },
      { name: "Far", rating: 4.1, open_now: false },
    ],
  );
  for (let i = 1; i < result.length; i++) {
    assert.ok(result[i - 1].distance_m <= result[i].distance_m);
  }
});
