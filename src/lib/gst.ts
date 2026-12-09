/** Mirrors the backend's state / IGST rule so the order preview matches what the server will charge. */
const COMPANY_STATE_CODE = "24"; // Gujarat

const STATES: [string, string][] = [
  ["jammu and kashmir", "01"], ["himachal pradesh", "02"], ["punjab", "03"], ["chandigarh", "04"], ["uttarakhand", "05"],
  ["haryana", "06"], ["delhi", "07"], ["rajasthan", "08"], ["uttar pradesh", "09"], ["bihar", "10"], ["sikkim", "11"],
  ["arunachal pradesh", "12"], ["nagaland", "13"], ["manipur", "14"], ["mizoram", "15"], ["tripura", "16"],
  ["meghalaya", "17"], ["assam", "18"], ["west bengal", "19"], ["jharkhand", "20"], ["odisha", "21"],
  ["chhattisgarh", "22"], ["madhya pradesh", "23"], ["gujarat", "24"],
  ["dadra and nagar haveli and daman and diu", "26"], ["maharashtra", "27"], ["karnataka", "29"], ["goa", "30"],
  ["lakshadweep", "31"], ["kerala", "32"], ["tamil nadu", "33"], ["puducherry", "34"],
  ["andaman and nicobar islands", "35"], ["telangana", "36"], ["andhra pradesh", "37"], ["ladakh", "38"],
];
const ABBR: Record<string, string> = {
  JK: "01", HP: "02", PB: "03", CH: "04", UK: "05", HR: "06", DL: "07", RJ: "08", UP: "09", BR: "10", SK: "11", AR: "12",
  NL: "13", MN: "14", MZ: "15", TR: "16", ML: "17", AS: "18", WB: "19", JH: "20", OD: "21", CG: "22", MP: "23", GJ: "24",
  DD: "26", MH: "27", KA: "29", GA: "30", LD: "31", KL: "32", TN: "33", PY: "34", AN: "35", TS: "36", AP: "37", LA: "38",
};

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

export function isInterState(gstNumber: string | null | undefined, state: string | null | undefined): boolean {
  const gstin = /^(\d{2})/.exec((gstNumber ?? "").trim());
  const n = norm(state ?? "");
  const code = gstin ? gstin[1] : (STATES.find(([name]) => name === n)?.[1] ?? ABBR[n.toUpperCase()] ?? null);
  return code !== null && code !== COMPANY_STATE_CODE;
}
