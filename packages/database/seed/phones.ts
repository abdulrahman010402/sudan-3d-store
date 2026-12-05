export type Port = "USB-C" | "Lightning" | "Micro-USB";
export interface PhoneSeed { brand: string; models: { name: string; port: Port; magsafe?: boolean }[] }

const c = (name: string) => ({ name, port: "USB-C" as Port });
const l = (name: string, magsafe = false) => ({ name, port: "Lightning" as Port, magsafe });
const m = (name: string) => ({ name, port: "USB-C" as Port, magsafe: true });

/**
 * Starter list of phones common in the Sudanese market. Ports and MagSafe flags are for the
 * standard models listed; the content manager can correct or extend the list from the dashboard.
 */
export const PHONES: PhoneSeed[] = [
  { brand: "Samsung", models: [
    c("Galaxy A05"), c("Galaxy A15"), c("Galaxy A25"), c("Galaxy A35"), c("Galaxy A55"),
    c("Galaxy S22"), c("Galaxy S23"), c("Galaxy S24"), c("Galaxy S24 Ultra"), c("Galaxy S25"),
  ] },
  { brand: "Apple", models: [
    l("iPhone 11"), l("iPhone XR"), l("iPhone 12", true), l("iPhone 12 Pro Max", true),
    l("iPhone 13", true), l("iPhone 13 Pro Max", true), l("iPhone 14", true), l("iPhone 14 Pro Max", true),
    m("iPhone 15"), m("iPhone 15 Pro Max"), m("iPhone 16"), m("iPhone 16 Pro Max"),
  ] },
  { brand: "Xiaomi", models: [
    c("Redmi 12"), c("Redmi 13C"), c("Redmi Note 12"), c("Redmi Note 13"), c("Redmi Note 13 Pro"),
    c("Redmi Note 14"), c("Poco X6"), c("Poco X6 Pro"),
  ] },
  { brand: "Tecno", models: [
    c("Spark 20"), c("Spark 20 Pro"), c("Spark 30"), c("Camon 30"), c("Pova 6"),
  ] },
  { brand: "Infinix", models: [
    c("Hot 40"), c("Hot 50"), c("Note 40"), c("Smart 8"), c("Zero 30"),
  ] },
  { brand: "itel", models: [c("A70"), c("P55"), c("S23")] },
  { brand: "Huawei", models: [c("Nova 11"), c("Nova 12"), c("P60"), c("Y9s")] },
  { brand: "Oppo", models: [c("A58"), c("A78"), c("Reno 11"), c("Reno 12")] },
  { brand: "Realme", models: [c("C55"), c("C67"), c("11"), c("12 Pro")] },
  { brand: "Vivo", models: [c("Y17s"), c("Y28"), c("V30")] },
  { brand: "Honor", models: [c("X6a"), c("X7b"), c("90")] },
  { brand: "Google", models: [c("Pixel 7"), c("Pixel 8"), c("Pixel 9")] },
];
