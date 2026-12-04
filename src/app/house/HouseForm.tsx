"use client";

import { useState, useTransition } from "react";
import { saveHomeProfileAction } from "@/app/actions/chat";
import type { HomeProfile } from "@/lib/types";

export default function HouseForm({ initial }: { initial: HomeProfile }) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof HomeProfile>(k: K, value: HomeProfile[K]) => {
    setSaved(false);
    setV((cur) => ({ ...cur, [k]: value }));
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await saveHomeProfileAction(v);
          if (res.ok) {
            setV(res.data);
            setSaved(true);
          } else setError(res.error);
        });
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="city">City</label>
          <input
            id="city"
            value={v.city}
            onChange={(e) => set("city", e.target.value)}
            className="mt-1 w-full"
            autoComplete="address-level2"
          />
        </div>
        <div>
          <label htmlFor="region">State</label>
          <input
            id="region"
            value={v.region}
            onChange={(e) => set("region", e.target.value)}
            className="mt-1 w-full"
            autoComplete="address-level1"
          />
        </div>
        <div>
          <label htmlFor="postal">ZIP code</label>
          <input
            id="postal"
            value={v.postalCode}
            onChange={(e) => set("postalCode", e.target.value)}
            className="mt-1 w-full"
            autoComplete="postal-code"
            inputMode="numeric"
          />
        </div>
        <div>
          <label htmlFor="year">Year built</label>
          <input
            id="year"
            value={v.yearBuilt ?? ""}
            onChange={(e) => {
              const n = Number.parseInt(e.target.value, 10);
              set("yearBuilt", Number.isFinite(n) ? n : null);
            }}
            className="mt-1 w-full"
            inputMode="numeric"
            placeholder="e.g. 1987"
          />
        </div>
      </div>
      <div>
        <label htmlFor="type">Type of home</label>
        <input
          id="type"
          value={v.homeType}
          onChange={(e) => set("homeType", e.target.value)}
          className="mt-1 w-full"
          placeholder="e.g. Single-family, 2 stories, crawlspace, ~1,800 sq ft"
        />
      </div>
      <div>
        <label htmlFor="about">About the house</label>
        <textarea
          id="about"
          value={v.about}
          onChange={(e) => set("about", e.target.value)}
          className="mt-1 field-sizing-content min-h-40 w-full text-sm leading-relaxed"
          placeholder={
            "Anything that helps with advice:\n" +
            "- Electrical: 200 A panel in the garage\n" +
            "- Water heater: 50 gal gas, 2016\n" +
            "- Roof: architectural shingles, 2019\n" +
            "- Water from the city; septic out back\n" +
            "- Soil is heavy clay; yard drains toward the house"
          }
        />
      </div>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-white hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {saved && <span className="text-sm text-[var(--accent)]">✓ Saved</span>}
      </div>
    </form>
  );
}
