// The electrical model behind the readout. Currents are typical datasheet figures
// (ESP32-C5 / ESP32-S3 Wi-Fi TX bursts, SX1262 TX at +14 dBm, ATGM336H < 25 mA,
// CC1101 RX ~17 mA, a 25 mm 5 V fan ~90 mA), not measurements of this build.
export const MODEL = {
  supply: 5.1, // V at the charger
  path: 0.2, // ohms: USB cable + pigtail + 3 A polyfuse
  fan: 0.09, // A, straight off the rail
  boards: {
    c5a: { idle: 0.08, busy: 0.35 },
    c5b: { idle: 0.08, busy: 0.35 },
    mesh: { idle: 0.07, busy: 0.18 },
    c5c: { idle: 0.1, busy: 0.38 }, // C5 #3 + CC1101 on its 3V3 pin
    sense: { idle: 0.14, busy: 0.34 }, // S3 Sense + GPS on its 3V3 pin
  },
};

// what each pick lights, and which board is busy when it is picked
export const UNITS = [
  { id: "c5a", name: "C5 #1 Wi-Fi", board: "c5a", lights: ["c5a"] },
  { id: "c5b", name: "C5 #2 Wi-Fi", board: "c5b", lights: ["c5b"] },
  { id: "c5c", name: "C5 #3 Wi-Fi", board: "c5c", lights: ["c5c"] },
  { id: "sub", name: "CC1101 433 MHz", board: "c5c", lights: ["sub"] },
  { id: "mesh", name: "Meshtastic LoRa", board: "mesh", lights: ["mesh"] },
  { id: "sense", name: "S3 Sense camera", board: "sense", lights: ["sense"] },
  { id: "gps", name: "GPS (shared)", board: "sense", lights: ["gps"] },
  { id: "power", name: "5 V input + fan", board: null, lights: ["power"] },
];

// 1N5817 forward drop: ~0.33 V at 80 mA, ~0.39 V at 350 mA, ~0.45 V at 1 A
export function readoutOf(model, id) {
  const unit = id ? [
    { id: "c5a", board: "c5a" }, { id: "c5b", board: "c5b" }, { id: "c5c", board: "c5c" }, { id: "sub", board: "c5c" },
    { id: "mesh", board: "mesh" }, { id: "sense", board: "sense" }, { id: "gps", board: "sense" }, { id: "power", board: null },
  ].find((u) => u.id === id) : null;
  const busy = unit ? unit.board : null;
  const all = id === "power";
  let total = model.fan;
  const current = {};
  for (const [name, b] of Object.entries(model.boards)) {
    current[name] = all || name === busy ? b.busy : b.idle;
    total += current[name];
  }
  const rail = model.supply - total * model.path;
  const drop = (i) => 0.28 + 0.055 * Math.log(1 + i / 0.05);
  if (!unit) return `idle · rail ${rail.toFixed(2)} V · ${total.toFixed(2)} A`;
  if (all) return `all transmitting · rail ${rail.toFixed(2)} V · ${total.toFixed(2)} A`;
  const at = rail - drop(current[busy]);
  return `${id === "gps" ? "gps via sense" : id === "sub" ? "cc1101 rx" : "tx"} · rail ${rail.toFixed(2)} V · board ${at.toFixed(2)} V · ${total.toFixed(2)} A`;
}
