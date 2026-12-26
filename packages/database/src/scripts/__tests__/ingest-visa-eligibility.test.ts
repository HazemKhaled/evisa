import {
  assertConsensusAgreement,
  assertSourcesFresh,
  buildDestinationVisaTypeMap,
  buildIngestPlan,
  type ConsensusApplyRecord,
  ConsensusViolationError,
  createD1IngestStore,
  type DroppedCountry,
  type ExistingEligibilityRecord,
  InactiveCountryDropError,
  type IngestDatabaseStore,
  type ObservationMap,
  parseRiedelDataset,
  parseRiedelStatus,
  parseTravelnowMatrix,
  parseTravelnowSources,
  type ProposalRecord,
  runVisaEligibilityIngest,
  StaleSourceError,
  TRAVELNOW_HEADER,
} from "../ingest-visa-eligibility";

const NOW = new Date("2026-12-19T12:00:00Z");

const TRAVELNOW_HEADER_LINE = TRAVELNOW_HEADER.join(",");

function travelnowCsv(
  rows: [passport: string, destination: string, status: string, days?: string][]
): string {
  const lines = rows.map(([passport, destination, status, days = ""]) =>
    [
      passport,
      "Name",
      destination,
      "Name",
      status,
      days,
      "wikipedia",
      passport,
      "",
      "",
      "",
      "agree",
    ].join(",")
  );
  return [TRAVELNOW_HEADER_LINE, ...lines].join("\n");
}

function sourcesCsv(rows: [passport: string, lastChecked: string][]): string {
  const lines = rows.map(([passport, lastChecked]) =>
    [
      passport,
      `https://en.wikipedia.org/wiki/Visa_requirements_for_${passport}_citizens`,
      `https://en.wikipedia.org/w/index.php?title=X&oldid=1`,
      lastChecked,
      lastChecked,
    ].join(",")
  );
  return [
    "passport_iso2,wikipedia_page,revision_url,page_edited_at,last_checked",
    ...lines,
  ].join("\n");
}

function riedelJson(
  rows: {
    passport: string;
    destination: string;
    status: string;
    days?: number | null;
    raw?: string | null;
    revision?: string;
  }[]
): string {
  const passports: Record<string, unknown[]> = {};
  for (const row of rows) {
    passports[row.passport] ??= [];
    passports[row.passport].push({
      passport: row.passport,
      destination: row.destination,
      status: row.status,
      allowed_stay_days: row.days ?? null,
      allowed_stay_raw: row.raw ?? null,
      source_url: "https://en.wikipedia.org/wiki/X",
      source_revision: row.revision ?? "1391139902",
    });
  }
  return JSON.stringify({ schema_version: "1.1.0", passports });
}

function observations(
  entries: [
    destination: string,
    passport: string,
    status: string,
    days: number | null,
  ][]
): ObservationMap {
  const map: ObservationMap = new Map();
  for (const [destination, passport, status, days] of entries) {
    map.set(`${destination}:${passport}`, {
      status: status as never,
      maxStayDays: days,
      observedAt: NOW,
      sourceUrl: "https://example.test",
      revision: null,
    });
  }
  return map;
}

const COUNTRY_CODES = new Set(["GB", "DE", "SA", "CN", "FR", "US"]);
const VISA_TYPES = new Map([
  ["GB", 1],
  ["DE", 2],
  ["SA", 3],
  ["CN", 4],
  ["FR", 5],
  ["US", 6],
]);

function existingRow(
  overrides: Partial<ExistingEligibilityRecord> = {}
): ExistingEligibilityRecord {
  return {
    id: 1,
    destinationCode: "GB",
    passportCode: "DE",
    visaTypeId: 1,
    eligibilityStatus: "visa_free",
    maxStayDays: 180,
    isActive: true,
    deletedAt: null,
    ...overrides,
  };
}

describe("parseTravelnowMatrix", () => {
  it("maps status codes and stay days", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([
        ["DE", "GB", "eta", "180"],
        ["SA", "CN", "vf", "30"],
        ["US", "FR", "vr"],
      ]),
      NOW
    );

    expect(parsed.rows.get("GB:DE")).toMatchObject({
      status: "eta",
      maxStayDays: 180,
    });
    expect(parsed.rows.get("CN:SA")).toMatchObject({
      status: "visa_free",
      maxStayDays: 30,
    });
    expect(parsed.rows.get("FR:US")).toMatchObject({
      status: "required",
      maxStayDays: null,
    });
    expect(parsed.totalRows).toBe(3);
  });

  it("files an e-visa as eta, not required", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([
        ["US", "SA", "ev", "90"],
        ["US", "GB", "vr"],
      ]),
      NOW
    );

    expect(parsed.rows.get("SA:US")).toMatchObject({
      status: "eta",
      maxStayDays: 90,
    });
    expect(parsed.rows.get("GB:US")).toMatchObject({ status: "required" });
  });

  it("skips a passport equal to the destination", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([["DE", "DE", "vf", "90"]]),
      NOW
    );
    expect(parsed.rows.size).toBe(0);
    expect(parsed.skippedSelf).toBe(1);
  });

  it("fails loudly when the header changes", () => {
    expect(() =>
      parseTravelnowMatrix("passport,destination,requirement\nDE,GB,90", NOW)
    ).toThrow(/header changed/);
  });

  it("counts unknown status codes instead of guessing", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([["DE", "GB", "mystery", ""]]),
      NOW
    );
    expect(parsed.rows.size).toBe(0);
    expect(parsed.skippedUnknownStatus).toBe(1);
  });
});

describe("parseTravelnowSources", () => {
  it("reports the newest last_checked timestamp", () => {
    const parsed = parseTravelnowSources(
      sourcesCsv([
        ["DE", "2026-12-19T05:35:44Z"],
        ["SA", "2026-12-18T05:35:44Z"],
      ])
    );
    expect(parsed.latestCheckedAt?.toISOString()).toBe(
      "2026-12-19T05:35:44.000Z"
    );
    expect(parsed.byPassport.get("DE")?.lastCheckedAt?.toISOString()).toBe(
      "2026-12-19T05:35:44.000Z"
    );
  });

  it("fails when the header changes", () => {
    expect(() =>
      parseTravelnowSources("passport,checked\nDE,2026-12-19")
    ).toThrow(/header changed/);
  });
});

describe("parseRiedelDataset", () => {
  it("maps statuses and keeps a months-only stay unread", () => {
    const parsed = parseRiedelDataset(
      riedelJson([
        { passport: "DE", destination: "GB", status: "eta", days: 180 },
        { passport: "SA", destination: "CN", status: "visa_free", days: 30 },
        {
          passport: "FR",
          destination: "US",
          status: "visa_required",
          days: null,
          raw: "3 months",
        },
      ]),
      NOW
    );

    expect(parsed.rows.get("GB:DE")).toMatchObject({
      status: "eta",
      maxStayDays: 180,
      revision: "1391139902",
    });
    expect(parsed.rows.get("US:FR")).toMatchObject({
      status: "required",
      maxStayDays: null,
    });
  });

  it("files an e-visa as eta, not required", () => {
    const parsed = parseRiedelDataset(
      riedelJson([
        { passport: "DE", destination: "GB", status: "evisa", days: 30 },
        { passport: "DE", destination: "US", status: "visa_required" },
      ]),
      NOW
    );

    expect(parsed.rows.get("GB:DE")).toMatchObject({
      status: "eta",
      maxStayDays: 30,
    });
    expect(parsed.rows.get("US:DE")).toMatchObject({ status: "required" });
  });

  it("skips statuses it does not know rather than guessing", () => {
    const parsed = parseRiedelDataset(
      riedelJson([{ passport: "DE", destination: "GB", status: "not_named" }]),
      NOW
    );
    expect(parsed.rows.size).toBe(0);
    expect(parsed.skippedUnknownStatus).toBe(1);
  });

  it("fails when the dataset shape changes", () => {
    expect(() => parseRiedelDataset(JSON.stringify({ rows: [] }), NOW)).toThrow(
      /shape changed/
    );
  });
});

describe("parseRiedelStatus", () => {
  it("reads the run timestamp", () => {
    const status = parseRiedelStatus(
      JSON.stringify({
        last_checked_at: "2026-12-14T21:00:32Z",
        last_run_status: "partial",
      })
    );
    expect(status.lastCheckedAt?.toISOString()).toBe(
      "2026-12-14T21:00:32.000Z"
    );
    expect(status.runStatus).toBe("partial");
  });
});

describe("assertSourcesFresh", () => {
  it("passes when both sources moved inside their window", () => {
    expect(() =>
      assertSourcesFresh(
        [
          {
            source: "travelnow",
            checkedAt: new Date("2026-12-19T05:00:00Z"),
            maxAgeHours: 72,
          },
          {
            source: "riedel",
            checkedAt: new Date("2026-12-14T21:00:00Z"),
            maxAgeHours: 21 * 24,
          },
        ],
        NOW
      )
    ).not.toThrow();
  });

  it("fails loudly when a source stopped moving", () => {
    expect(() =>
      assertSourcesFresh(
        [
          {
            source: "travelnow",
            checkedAt: new Date("2026-12-01T05:00:00Z"),
            maxAgeHours: 72,
          },
        ],
        NOW
      )
    ).toThrow(StaleSourceError);
  });

  it("fails when a source reports no timestamp at all", () => {
    expect(() =>
      assertSourcesFresh(
        [{ source: "riedel", checkedAt: null, maxAgeHours: 504 }],
        NOW
      )
    ).toThrow(/no refresh timestamp/);
  });
});

function planFor(
  travelnow: ObservationMap,
  riedel: ObservationMap,
  existingRows: ExistingEligibilityRecord[] = []
) {
  return buildIngestPlan({
    travelnow,
    riedel,
    validCountryCodes: COUNTRY_CODES,
    visaTypeIdByDestination: VISA_TYPES,
    existingRows,
    now: NOW,
  });
}

describe("buildIngestPlan", () => {
  it("applies a pair the two sources agree on", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([["GB", "DE", "eta", 180]])
    );
    expect(plan.toApply).toHaveLength(1);
    expect(plan.proposals).toHaveLength(0);
    expect(plan.toApply[0]).toMatchObject({
      destinationCode: "GB",
      passportCode: "DE",
      status: "eta",
      maxStayDays: 180,
    });
  });

  it("leaves an agreed pair that already matches the stored rule alone", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([["GB", "DE", "eta", 180]]),
      [existingRow({ eligibilityStatus: "eta", maxStayDays: 180 })]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(0);
    expect(plan.unchanged).toBe(1);
  });

  it("updates an agreed pair whose stored value is out of date", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([["GB", "DE", "eta", 180]]),
      [existingRow({ eligibilityStatus: "visa_free", maxStayDays: 180 })]
    );
    expect(plan.toApply).toHaveLength(1);
    expect(plan.proposals).toHaveLength(0);
  });

  it("queues a status disagreement and never applies it", () => {
    const plan = planFor(
      observations([["CN", "SA", "required", null]]),
      observations([["CN", "SA", "visa_free", 30]]),
      [
        existingRow({
          destinationCode: "CN",
          passportCode: "SA",
          visaTypeId: 4,
          eligibilityStatus: "visa_free",
          maxStayDays: 180,
        }),
      ]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0]).toMatchObject({
      travelnowStatus: "required",
      travelnowMaxStayDays: null,
      riedelStatus: "visa_free",
      riedelMaxStayDays: 30,
      currentStatus: "visa_free",
      currentMaxStayDays: 180,
    });
  });

  it("treats a stay the sources state differently as a disagreement", () => {
    const plan = planFor(
      observations([["GB", "DE", "visa_free", 90]]),
      observations([["GB", "DE", "visa_free", null]]),
      [existingRow({ eligibilityStatus: "visa_free", maxStayDays: 90 })]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0].changeKind).toBe("max_stay");
  });

  it("queues a months-only stay rather than converting it to days", () => {
    const travelnow = parseTravelnowMatrix(
      travelnowCsv([["DE", "GB", "vf", "90"]]),
      NOW
    );
    const riedel = parseRiedelDataset(
      riedelJson([
        {
          passport: "DE",
          destination: "GB",
          status: "visa_free",
          days: null,
          raw: "3 months",
        },
      ]),
      NOW
    );
    const plan = planFor(travelnow.rows, riedel.rows);
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0]).toMatchObject({
      travelnowMaxStayDays: 90,
      riedelMaxStayDays: null,
    });
  });

  it("applies nothing when only one source carries the pair", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([])
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(0);
    expect(plan.skippedSingleSource).toBe(1);
  });

  it("never reopens a rule an admin deactivated", () => {
    const plan = planFor(
      observations([
        ["GB", "DE", "eta", 180],
        ["FR", "US", "visa_free", 90],
      ]),
      observations([
        ["GB", "DE", "eta", 180],
        ["FR", "US", "required", null],
      ]),
      [
        existingRow({ isActive: false }),
        existingRow({
          id: 2,
          destinationCode: "FR",
          passportCode: "US",
          visaTypeId: 5,
          isActive: false,
        }),
      ]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(0);
    expect(plan.skippedInactiveRule).toBe(2);
  });

  it("leaves a row an editor verified against a government page alone", () => {
    const plan = planFor(
      observations([["GB", "DE", "visa_free", 180]]),
      observations([["GB", "DE", "visa_free", 180]]),
      [
        existingRow({
          eligibilityStatus: "eta",
          sourceUrl: "https://www.gov.uk/guidance/immigration-rules",
          sourceKind: "authority",
        }),
      ]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.skippedAuthority).toBe(1);
  });

  it("does not queue a proposal for a verified row the two sources disagree on", () => {
    const plan = planFor(
      observations([["GB", "DE", "visa_free", 180]]),
      observations([["GB", "DE", "required", null]]),
      [
        existingRow({
          sourceUrl: "https://www.gov.uk/guidance/immigration-rules",
          sourceKind: "authority",
        }),
      ]
    );
    expect(plan.proposals).toHaveLength(0);
    expect(plan.skippedAuthority).toBe(1);
  });

  it("treats a row carrying only a source URL as verified", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([["GB", "DE", "eta", 180]]),
      [
        existingRow({
          sourceUrl: "https://www.gov.uk/",
          eligibilityStatus: "visa_free",
        }),
      ]
    );
    expect(plan.toApply).toHaveLength(0);
    expect(plan.skippedAuthority).toBe(1);
  });

  it("still applies over a row the ingest wrote itself", () => {
    const plan = planFor(
      observations([["GB", "DE", "eta", 180]]),
      observations([["GB", "DE", "eta", 180]]),
      [existingRow({ sourceKind: "aggregate", eligibilityStatus: "visa_free" })]
    );
    expect(plan.toApply).toHaveLength(1);
    expect(plan.skippedAuthority).toBe(0);
  });

  it("skips pairs with no tourist visa type for the destination", () => {
    const plan = buildIngestPlan({
      travelnow: observations([["ZZ", "DE", "eta", 180]]),
      riedel: observations([["ZZ", "DE", "eta", 180]]),
      validCountryCodes: new Set(["DE", "ZZ"]),
      visaTypeIdByDestination: new Map([["DE", 2]]),
      existingRows: [],
      now: NOW,
    });
    expect(plan.toApply).toHaveLength(0);
    expect(plan.skippedNoVisaType).toBe(1);
    expect(plan.droppedCountries).toEqual([]);
  });
});

describe("assertConsensusAgreement", () => {
  const base: ConsensusApplyRecord = {
    destinationCode: "GB",
    passportCode: "DE",
    visaTypeId: 1,
    status: "eta",
    maxStayDays: 180,
    travelnowStatus: "eta",
    travelnowMaxStayDays: 180,
    riedelStatus: "eta",
    riedelMaxStayDays: 180,
    observedAt: NOW,
    updatedAt: NOW,
  };

  it("accepts a record the two sources agree on", () => {
    expect(() => assertConsensusAgreement(base)).not.toThrow();
  });

  it("refuses a record the two sources disagree on", () => {
    expect(() =>
      assertConsensusAgreement({ ...base, travelnowStatus: "visa_free" })
    ).toThrow(ConsensusViolationError);
  });

  it("refuses a record whose stays disagree", () => {
    expect(() =>
      assertConsensusAgreement({ ...base, riedelMaxStayDays: 90 })
    ).toThrow(ConsensusViolationError);
  });
});

interface FakeStore extends IngestDatabaseStore {
  applied: ConsensusApplyRecord[][];
  proposed: ProposalRecord[][];
}

function fakeStore(existingRows: ExistingEligibilityRecord[] = []): FakeStore {
  const applied: ConsensusApplyRecord[][] = [];
  const proposed: ProposalRecord[][] = [];
  return {
    applied,
    proposed,
    getActiveCountryCodes: async () => [...COUNTRY_CODES],
    getInactiveCountryCodes: async () => [],
    getActiveVisaTypes: async () =>
      [...VISA_TYPES].map(([destinationCode, id]) => ({
        id,
        destinationCode,
        type: "tourist",
      })),
    getExistingEligibilities: async () => existingRows,
    applyConsensus: async records => {
      applied.push([...records]);
    },
    upsertProposals: async records => {
      proposed.push([...records]);
    },
    supersedeProposalsWithAuthorityRule: async () => 0,
  };
}

function fetchStub(options: {
  matrix: string;
  sources: string;
  riedel: string;
  status: string;
}): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    const body = url.includes("visa-matrix")
      ? options.matrix
      : url.includes("sources.csv")
        ? options.sources
        : url.includes("all.json")
          ? options.riedel
          : options.status;
    return new Response(body, { status: 200 });
  }) as unknown as typeof fetch;
}

const FRESH_SOURCES = sourcesCsv([["DE", "2026-12-19T05:35:44Z"]]);
const FRESH_STATUS = JSON.stringify({
  last_checked_at: "2026-12-14T21:00:32Z",
  last_run_status: "ok",
});
const QUIET_LOGGER = {
  info: (): void => undefined,
  warn: (): void => undefined,
  error: (): void => undefined,
};

describe("runVisaEligibilityIngest", () => {
  it("applies consensus rows and queues every disagreement", async () => {
    const store = fakeStore([
      existingRow({ eligibilityStatus: "visa_free", maxStayDays: 180 }),
    ]);

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([
          ["DE", "GB", "eta", "180"],
          ["SA", "CN", "vr", ""],
        ]),
        sources: FRESH_SOURCES,
        riedel: riedelJson([
          { passport: "DE", destination: "GB", status: "eta", days: 180 },
          { passport: "SA", destination: "CN", status: "visa_free", days: 30 },
        ]),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger: QUIET_LOGGER,
    });

    expect(summary.applied).toBe(1);
    expect(summary.proposalsQueued).toBe(1);
    expect(store.applied.flat()).toHaveLength(1);
    expect(store.proposed.flat()).toHaveLength(1);
  });

  it("logs the source statuses it cannot map instead of only counting them", async () => {
    const store = fakeStore();
    const errors: unknown[][] = [];
    const logger = {
      info: (): void => undefined,
      warn: (): void => undefined,
      error: (...args: unknown[]): void => {
        errors.push(args);
      },
    };

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([["KI", "AE", "vf", "30"]]),
        sources: FRESH_SOURCES,
        riedel: riedelJson([
          { passport: "KI", destination: "AE", status: "permit_required" },
          { passport: "KI", destination: "AF", status: "special" },
        ]),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger,
    });

    expect(summary.riedelUnknownStatuses).toEqual([
      "permit_required (1)",
      "special (1)",
    ]);
    // The run does not fail on it, but it says so: a status with no mapping
    // drops every pair that carries it, which is how 1,676 rows went missing.
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toBe("riedel published statuses with no mapping");
    expect(errors[0][1]).toEqual({
      statuses: ["permit_required (1)", "special (1)"],
      rows: 2,
    });
  });

  it("never hands a disagreement to the apply path", async () => {
    const store = fakeStore();

    await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([
          ["SA", "CN", "vr", ""],
          ["SA", "DE", "vr", ""],
        ]),
        sources: FRESH_SOURCES,
        riedel: riedelJson([
          { passport: "SA", destination: "CN", status: "visa_free", days: 30 },
          { passport: "SA", destination: "DE", status: "visa_free", days: 90 },
        ]),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger: QUIET_LOGGER,
    });

    expect(store.applied.flat()).toHaveLength(0);
    expect(store.proposed.flat()).toHaveLength(2);
  });

  it("refuses to run on a stale source and writes nothing", async () => {
    const store = fakeStore();

    await expect(
      runVisaEligibilityIngest({
        store,
        fetchFn: fetchStub({
          matrix: travelnowCsv([["DE", "GB", "eta", "180"]]),
          sources: sourcesCsv([["DE", "2026-11-01T05:35:44Z"]]),
          riedel: riedelJson([
            { passport: "DE", destination: "GB", status: "eta", days: 180 },
          ]),
          status: FRESH_STATUS,
        }),
        now: NOW,
        logger: QUIET_LOGGER,
      })
    ).rejects.toThrow(StaleSourceError);

    expect(store.applied).toHaveLength(0);
    expect(store.proposed).toHaveLength(0);
  });
});

describe("ingest wiring", () => {
  it("builds the destination map from tourist visa types only", () => {
    const map = buildDestinationVisaTypeMap([
      { id: 1, destinationCode: "gb", type: "tourist" },
      { id: 2, destinationCode: "GB", type: "business" },
      { id: 3, destinationCode: "GB", type: "tourist" },
      { id: 4, destinationCode: "DE", type: "student" },
    ]);
    expect([...map.entries()]).toEqual([["GB", 1]]);
  });

  it("fails when the D1 binding is missing", async () => {
    await expect(createD1IngestStore(undefined)).rejects.toThrow(
      /D1 database binding is not available/
    );
  });

  it("fails when a source returns an error status", async () => {
    const store = fakeStore();
    const failingFetch = (async () =>
      new Response("nope", { status: 503 })) as unknown as typeof fetch;

    await expect(
      runVisaEligibilityIngest({
        store,
        fetchFn: failingFetch,
        now: NOW,
        logger: QUIET_LOGGER,
      })
    ).rejects.toThrow(/Failed to fetch/);
    expect(store.applied).toHaveLength(0);
  });

  it("rejects a batch size that is not a positive integer", async () => {
    const store = fakeStore();
    await expect(
      runVisaEligibilityIngest({
        store,
        fetchFn: fetchStub({
          matrix: travelnowCsv([]),
          sources: FRESH_SOURCES,
          riedel: riedelJson([]),
          status: FRESH_STATUS,
        }),
        batchSize: 0,
        now: NOW,
        logger: QUIET_LOGGER,
      })
    ).rejects.toThrow(/batchSize/);
  });

  it("can skip the freshness guard for a local dry run", async () => {
    const store = fakeStore();
    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([["DE", "GB", "eta", "180"]]),
        sources: sourcesCsv([["DE", "2020-01-01T00:00:00Z"]]),
        riedel: riedelJson([
          { passport: "DE", destination: "GB", status: "eta", days: 180 },
        ]),
        status: FRESH_STATUS,
      }),
      skipFreshnessCheck: true,
      now: NOW,
      logger: QUIET_LOGGER,
    });
    expect(summary.applied).toBe(1);
  });
});

describe("parser edges the ingest meets in the wild", () => {
  it("reads a quoted cell, including an escaped quote inside it", () => {
    const csv = [
      TRAVELNOW_HEADER_LINE,
      '"DE","Ger""many, Fed","GB","United Kingdom","vf","90","wikipedia","DE","","","","agree"',
    ].join("\n");

    const parsed = parseTravelnowMatrix(csv, NOW);

    expect(parsed.rows.get("GB:DE")?.status).toBe("visa_free");
    expect(parsed.rows.get("GB:DE")?.maxStayDays).toBe(90);
    expect(parsed.skippedMalformed).toBe(0);
  });

  it("keeps a stay it cannot read as days unset rather than guessing", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([
        ["DE", "GB", "vf", "0"],
        ["FR", "GB", "vf", "abc"],
        ["US", "GB", "vf", "  "],
      ]),
      NOW
    );

    expect(parsed.rows.get("GB:DE")?.maxStayDays).toBeNull();
    expect(parsed.rows.get("GB:FR")?.maxStayDays).toBeNull();
    expect(parsed.rows.get("GB:US")?.maxStayDays).toBeNull();
  });

  it("fails when the matrix file is empty", () => {
    expect(() => parseTravelnowMatrix("", NOW)).toThrow(
      "travelnow matrix is empty"
    );
  });

  it("counts a short row and a non-ISO row as malformed and keeps going", () => {
    const csv = [
      TRAVELNOW_HEADER_LINE,
      "DE,Name,GB",
      "DEU,Name,GB,Name,vf,90,wikipedia,DEU,,,,",
      "FR,Name,GB,Name,vf,90,wikipedia,FR,,,,",
    ].join("\n");

    const parsed = parseTravelnowMatrix(csv, NOW);

    expect(parsed.skippedMalformed).toBe(2);
    expect(parsed.rows.get("GB:FR")).toBeDefined();
  });

  it("fails when the sources file is empty", () => {
    expect(() => parseTravelnowSources("")).toThrow(
      "travelnow sources file is empty"
    );
  });

  it("skips a sources row whose passport is not an ISO code", () => {
    const csv = [
      "passport_iso2,wikipedia_page,revision_url,page_edited_at,last_checked",
      "ZZZ,https://en.wikipedia.org/wiki/X,https://en.wikipedia.org/w/index.php?oldid=1,2026-12-18T00:00:00Z,2026-12-18T00:00:00Z",
      "DE,https://en.wikipedia.org/wiki/X,https://en.wikipedia.org/w/index.php?oldid=1,2026-12-18T00:00:00Z,2026-12-19T00:00:00Z",
    ].join("\n");

    const parsed = parseTravelnowSources(csv);

    expect(parsed.byPassport.has("DE")).toBe(true);
    expect(parsed.byPassport.size).toBe(1);
  });

  it("fails when the Riedel status file is not an object", () => {
    expect(() => parseRiedelStatus("null")).toThrow(
      "Riedel status file shape changed: not an object"
    );
  });
});

describe("buildIngestPlan change kinds and skips", () => {
  it("records the disagreement against the field the sources differ on", () => {
    // The stored rule already matches travelnow's status, so the only thing the
    // sources disagree about is the stay.
    const plan = buildIngestPlan({
      travelnow: observations([["GB", "DE", "visa_free", 180]]),
      riedel: observations([["GB", "DE", "visa_free", 90]]),
      validCountryCodes: COUNTRY_CODES,
      visaTypeIdByDestination: VISA_TYPES,
      existingRows: [existingRow()],
      now: NOW,
    });

    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0].changeKind).toBe("max_stay");
  });

  it("records a status change kind when the stored stay matches but the sources disagree on status", () => {
    const plan = buildIngestPlan({
      travelnow: observations([["GB", "DE", "visa_free", 180]]),
      riedel: observations([["GB", "DE", "eta", 180]]),
      validCountryCodes: COUNTRY_CODES,
      visaTypeIdByDestination: VISA_TYPES,
      existingRows: [existingRow()],
      now: NOW,
    });

    expect(plan.proposals[0].changeKind).toBe("status");
  });

  it("counts a pair with no tourist visa type as skipped rather than queued", () => {
    const plan = buildIngestPlan({
      travelnow: observations([["CN", "DE", "required", null]]),
      riedel: observations([["CN", "DE", "required", null]]),
      validCountryCodes: COUNTRY_CODES,
      visaTypeIdByDestination: new Map([["GB", 1]]),
      existingRows: [],
      now: NOW,
    });

    expect(plan.skippedNoVisaType).toBe(1);
    expect(plan.toApply).toHaveLength(0);
    expect(plan.proposals).toHaveLength(0);
    expect(plan.droppedCountries).toEqual([]);
  });
});

/**
 * The source vocabularies are outside this repo, and a status this ingest does
 * not map costs every pair that carries it: the row is dropped, so the site
 * reports "unknown" instead of the source's answer. That is how
 * `permit_required`, `special` and `admission_refused` (1,676 Riedel rows in
 * the 2026-12-14 dataset) are missing today, and how an older import left
 * `e_visa` and `not_admitted` rows in the table.
 *
 * These tests pin what the sources publish, so adding a mapping - or a source
 * adding a value - is a visible change here rather than a quiet drop.
 */
describe("source status vocabulary", () => {
  it("maps every Riedel status except the two that are still unmapped", () => {
    const published = [
      "visa_free",
      "visa_required",
      "evisa",
      "visa_on_arrival",
      "permit_required",
      "eta",
      "special",
      "admission_refused",
      "travel_ban",
    ];

    const parsed = parseRiedelDataset(
      riedelJson(
        published.map((status, index) => ({
          passport: "KI",
          destination: ["AE", "AF", "AL", "AM", "AO", "AR", "AT", "AU", "AZ"][
            index
          ],
          status,
        }))
      ),
      NOW
    );

    // Mapped and usable today.
    expect(parsed.rows.size).toBe(7);
    // Unmapped, reported with the row count each costs. `permit_required` is
    // left out on purpose: a permit is not a visa, and telling a traveller they
    // need a visa when they need a permit is a different claim. `special` is
    // free text and cannot be mapped safely.
    expect(parsed.unknownStatuses).toEqual([
      "permit_required (1)",
      "special (1)",
    ]);
  });

  it("maps every travelnow status code", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([
        ["KI", "AE", "vf", "30"],
        ["KI", "AF", "voa", "30"],
        ["KI", "AL", "eta", "30"],
        ["KI", "AM", "ev", "30"],
        ["KI", "AO", "vr", "30"],
        ["KI", "AR", "ban", "30"],
        ["KI", "AT", "idc", "30"],
      ]),
      NOW
    );

    expect(parsed.skippedUnknownStatus).toBe(0);
    expect(parsed.unknownStatuses).toEqual([]);
    expect(parsed.rows.size).toBe(7);
  });

  it("names a travelnow status code that has no mapping", () => {
    const parsed = parseTravelnowMatrix(
      travelnowCsv([["KI", "AE", "xx", "30"]]),
      NOW
    );

    expect(parsed.skippedUnknownStatus).toBe(1);
    expect(parsed.unknownStatuses).toEqual(["xx (1)"]);
  });
});

/**
 * A country the sync stops writing is invisible in the row counts: the table
 * keeps whatever the last good run left there, the site keeps serving it, and
 * the only trace is one integer in a summary nobody reads. Kiribati sat like
 * that for nine months. These tests pin the report that makes it visible, and
 * the invariant that every pair the sources carry ends up decided or named.
 */
describe("buildIngestPlan dropped-pair reporting", () => {
  // KI is in neither COUNTRY_CODES nor VISA_TYPES, which is what a soft-deleted
  // country looks like to the plan: excluded from the active set while the
  // sources still publish its pairs.
  const KI_PAIRS = {
    travelnow: observations([
      ["KI", "DE", "visa_free", 90],
      ["DE", "KI", "visa_free", 90],
      ["FR", "US", "eta", 90],
    ]),
    riedel: observations([
      ["KI", "DE", "visa_free", 90],
      ["DE", "KI", "visa_free", 90],
      ["FR", "US", "eta", 90],
    ]),
  };

  it("names a soft-deleted country the sources still carry", () => {
    const plan = buildIngestPlan({
      ...KI_PAIRS,
      validCountryCodes: COUNTRY_CODES,
      inactiveCountryCodes: new Set(["KI"]),
      visaTypeIdByDestination: VISA_TYPES,
      existingRows: [
        existingRow({
          destinationCode: "KI",
          passportCode: "DE",
          visaTypeId: 206,
          maxStayDays: 90,
        }),
      ],
      now: NOW,
    });

    expect(plan.skippedInactiveCountry).toBe(2);
    expect(plan.skippedUnknownCountry).toBe(0);
    expect(plan.droppedCountries).toEqual<DroppedCountry[]>([
      {
        code: "KI",
        reason: "inactive_country",
        pairs: 2,
        holdsActiveRows: true,
      },
    ]);
    // The pairs that had nothing to do with KI still landed.
    expect(plan.toApply).toHaveLength(1);
  });

  it("separates a code we have never seen from one we excluded", () => {
    const plan = buildIngestPlan({
      travelnow: observations([["ZZ", "DE", "eta", 180]]),
      riedel: observations([["ZZ", "DE", "eta", 180]]),
      validCountryCodes: COUNTRY_CODES,
      inactiveCountryCodes: new Set(["KI"]),
      visaTypeIdByDestination: VISA_TYPES,
      existingRows: [],
      now: NOW,
    });

    expect(plan.skippedUnknownCountry).toBe(1);
    expect(plan.skippedInactiveCountry).toBe(0);
    expect(plan.droppedCountries).toEqual<DroppedCountry[]>([
      {
        code: "ZZ",
        reason: "unknown_country",
        pairs: 1,
        holdsActiveRows: false,
      },
    ]);
  });

  it("counts a pair missing on both ends once, against the destination", () => {
    const plan = buildIngestPlan({
      travelnow: observations([["ZZ", "YY", "eta", 180]]),
      riedel: observations([["ZZ", "YY", "eta", 180]]),
      validCountryCodes: COUNTRY_CODES,
      visaTypeIdByDestination: VISA_TYPES,
      existingRows: [],
      now: NOW,
    });

    expect(plan.skippedUnknownCountry).toBe(1);
    expect(plan.droppedCountries.map(dropped => dropped.code)).toEqual(["ZZ"]);
  });
});

describe("runVisaEligibilityIngest drop reporting", () => {
  const matrixWithKI = travelnowCsv([
    ["DE", "KI", "vf", "90"],
    ["KI", "DE", "vf", "90"],
    ["DE", "GB", "eta", "180"],
  ]);
  const riedelWithKI = riedelJson([
    { passport: "DE", destination: "KI", status: "visa_free", days: 90 },
    { passport: "KI", destination: "DE", status: "visa_free", days: 90 },
    { passport: "DE", destination: "GB", status: "eta", days: 180 },
  ]);
  const sourcesWithKI = sourcesCsv([
    ["DE", "2026-12-19T05:35:44Z"],
    ["KI", "2026-12-19T05:35:44Z"],
  ]);

  function errorLogger() {
    const errors: unknown[][] = [];
    return {
      errors,
      logger: {
        info: (): void => undefined,
        warn: (): void => undefined,
        error: (...args: unknown[]): void => {
          errors.push(args);
        },
      },
    };
  }

  it("logs an error naming a country it dropped for being soft-deleted", async () => {
    const store = {
      ...fakeStore(),
      getInactiveCountryCodes: async () => ["KI"],
    };
    const { errors, logger } = errorLogger();

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: matrixWithKI,
        sources: sourcesWithKI,
        riedel: riedelWithKI,
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger,
    });

    expect(summary.skippedInactiveCountry).toBe(2);
    expect(summary.droppedCountries).toEqual<DroppedCountry[]>([
      {
        code: "KI",
        reason: "inactive_country",
        pairs: 2,
        holdsActiveRows: false,
      },
    ]);
    expect(errors[0]?.[0]).toBe(
      "ingest dropped pairs for inactive or deleted countries"
    );
    expect(JSON.stringify(errors[0]?.[1])).toContain("KI");
  });

  it("fails the run when the dropped country still holds active rows, after writing the rest", async () => {
    const store = {
      ...fakeStore([
        existingRow({
          destinationCode: "KI",
          passportCode: "DE",
          visaTypeId: 206,
          maxStayDays: 90,
        }),
      ]),
      getInactiveCountryCodes: async () => ["KI"],
    };

    let caught: unknown;
    try {
      await runVisaEligibilityIngest({
        store,
        fetchFn: fetchStub({
          matrix: matrixWithKI,
          sources: sourcesWithKI,
          riedel: riedelWithKI,
          status: FRESH_STATUS,
        }),
        now: NOW,
        logger: QUIET_LOGGER,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(InactiveCountryDropError);
    expect(
      (caught as InactiveCountryDropError).countries.map(c => c.code)
    ).toEqual(["KI"]);
    // Pairs that were not about KI reached the table before the throw.
    expect(store.applied.flat()).toHaveLength(1);
  });

  it("stays green when nothing was dropped for a country", async () => {
    const store = fakeStore();

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([["DE", "GB", "eta", "180"]]),
        sources: FRESH_SOURCES,
        riedel: riedelJson([
          { passport: "DE", destination: "GB", status: "eta", days: 180 },
        ]),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger: QUIET_LOGGER,
    });

    expect(summary.droppedCountries).toEqual([]);
    expect(summary.skippedInactiveCountry).toBe(0);
  });

  /**
   * The assertion that would have caught Kiribati on the first run after the
   * filter landed: every active country with an active visa type gets at least
   * one row written, because the sources carry its pairs.
   */
  it("writes at least one row for every active country with a visa type", async () => {
    const codes = [...COUNTRY_CODES];
    const pairs = codes.flatMap(destination =>
      codes
        .filter(passport => passport !== destination)
        .map(passport => [passport, destination] as const)
    );
    const store = fakeStore();

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv(
          pairs.map(
            ([passport, destination]) =>
              [passport, destination, "vf", "90"] as [
                string,
                string,
                string,
                string,
              ]
          )
        ),
        sources: sourcesCsv(
          codes.map(code => [code, "2026-12-19T05:35:44Z"] as [string, string])
        ),
        riedel: riedelJson(
          pairs.map(([passport, destination]) => ({
            passport,
            destination,
            status: "visa_free",
            days: 90,
          }))
        ),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger: QUIET_LOGGER,
    });

    const written = store.applied.flat();
    expect(summary.droppedCountries).toEqual([]);
    expect(written).toHaveLength(pairs.length);
    for (const code of codes) {
      expect(written.some(row => row.destinationCode === code)).toBe(true);
      expect(written.some(row => row.passportCode === code)).toBe(true);
    }
  });

  it("accounts for every pair the sources carry: decided, or a named reason", async () => {
    const store = fakeStore([existingRow()]);

    const summary = await runVisaEligibilityIngest({
      store,
      fetchFn: fetchStub({
        matrix: travelnowCsv([
          ["DE", "GB", "eta", "180"],
          ["SA", "CN", "vr", ""],
          ["US", "FR", "vf", "90"],
          ["ZZ", "DE", "vf", "90"],
          ["DE", "ZZ", "vf", "90"],
          ["CN", "SA", "vf", "90"],
        ]),
        sources: FRESH_SOURCES,
        riedel: riedelJson([
          { passport: "DE", destination: "GB", status: "eta", days: 180 },
          { passport: "SA", destination: "CN", status: "visa_free", days: 30 },
          { passport: "US", destination: "FR", status: "visa_free", days: 90 },
          { passport: "ZZ", destination: "DE", status: "visa_free", days: 90 },
          { passport: "DE", destination: "ZZ", status: "visa_free", days: 90 },
        ]),
        status: FRESH_STATUS,
      }),
      now: NOW,
      logger: QUIET_LOGGER,
    });

    const accountedFor =
      summary.agreedPairs +
      summary.disagreedPairs +
      summary.skippedSingleSource +
      summary.skippedUnknownCountry +
      summary.skippedInactiveCountry +
      summary.skippedNoVisaType +
      summary.skippedInactiveRule;

    expect(summary.travelnowRows).toBe(6);
    expect(accountedFor).toBe(summary.travelnowRows);
    expect(summary.skippedUnknownCountry).toBe(2);
  });
});
