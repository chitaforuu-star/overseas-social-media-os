export type ReportRow = Record<string, string | number | boolean | null | undefined>;
export const volumes = ["views","likes","comments","shares","clicks","orders","sales"] as const;
export const confirmedFees = ["confirmed_creator_fee","confirmed_sample_fee","confirmed_shipping_fee"] as const;
export const actualFees = ["actual_creator_fee","sample_cost","shipping_cost"] as const;

export function readAmount(value: ReportRow[string]): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function completeTotal(values: (number | null)[]) {
  return values.length > 0 && values.every((value) => value !== null)
    ? values.reduce<number>((total, value) => total + (value ?? 0),0) : null;
}

export function reportMetrics(spend: number | null, views: number | null, orders: number | null, sales: number | null) {
  const ratio = (numerator: number | null, denominator: number | null) =>
    numerator !== null && denominator !== null && denominator > 0 ? numerator / denominator : null;
  return { cpv: ratio(spend,views), cpm: ratio(spend === null ? null : spend * 1000,views),
    cpa: ratio(spend,orders), roas: ratio(sales,spend) };
}

export function buildCreatorReports(names: ReadonlyMap<string,string>, rows: ReportRow[], samples: ReportRow[]) {
  const byCreator = new Map(rows.map((row) => [row.campaign_creator_id,row]));
  const bySample = new Map<string, ReportRow[]>();
  for (const sample of samples) {
    const id = String(sample.campaign_creator_id);
    const list = bySample.get(id) ?? [];
    list.push(sample);
    bySample.set(id,list);
  }
  return [...names.entries()].map(([id, name]) => {
    const row = byCreator.get(id);
    const associated = bySample.get(id) ?? [];
    const scope = Object.fromEntries([...volumes,...confirmedFees].map((key) => [key,readAmount(row?.[key])])) as
      Record<typeof volumes[number] | typeof confirmedFees[number], number | null>;
    const actual = {
      actual_creator_fee: readAmount(row?.actual_creator_fee),
      sample_cost: associated.length ? completeTotal(associated.map((item) => readAmount(item.sample_cost))) : 0,
      shipping_cost: associated.length ? completeTotal(associated.map((item) => readAmount(item.shipping_cost))) : 0,
    };
    const spend = completeTotal(Object.values(actual));
    return { id, name, date: typeof row?.measured_on === "string" ? row.measured_on : "", ...scope, ...actual,
      spend, confirmed: completeTotal(confirmedFees.map((key) => scope[key])),
      ...reportMetrics(spend,scope.views,scope.orders,scope.sales) };
  });
}

export function reportCsv(rows: (string | number | null | undefined)[][]) {
  return "\ufeff" + rows.map((row) => row.map((value) => {
    let cell = String(value ?? "");
    if (typeof value === "string" && /^[\s\u200b]*[=+\-@]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"','""') + '"';
  }).join(",")).join("\r\n");
}
