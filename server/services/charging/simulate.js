// Charging calculations for a simulated session. OWNER: Berfin (dev/berfin-ozcelik).
const CHARGING_EFFICIENCY = 0.9;
const TAPER_AT_SOC = 80;
const TAPER_POWER_FACTOR = 0.5;

/**
 * Compute progress from real elapsed seconds and a session's battery, power and price inputs.
 * simSpeed is simulated seconds per real second. Power ratings and simSpeed must be positive.
 * durationMinutes measures simulated charging time; secondsToTarget measures real time.
 */
export function simulateCharging({
  elapsedSeconds,
  simSpeed,
  chargerPowerKw,
  vehiclePowerLimitKw,
  batteryKwh,
  startSoc,
  targetSoc,
  pricePerKwh,
}) {
  const chargingPowerKw = Math.min(chargerPowerKw, vehiclePowerLimitKw) * CHARGING_EFFICIENCY;
  const reducedPowerKw = chargingPowerKw * TAPER_POWER_FACTOR;
  const targetEnergyKwh = batteryKwh * Math.max(0, targetSoc - startSoc) / 100;
  const energyBeforeTaperKwh = batteryKwh * Math.max(0, Math.min(targetSoc, TAPER_AT_SOC) - startSoc) / 100;

  const minutesBeforeTaper = energyBeforeTaperKwh * 60 / chargingPowerKw;
  const minutesAfterTaper = (targetEnergyKwh - energyBeforeTaperKwh) * 60 / reducedPowerKw;
  const minutesToTarget = minutesBeforeTaper + minutesAfterTaper;
  const elapsedMinutes = Math.max(0, elapsedSeconds) * simSpeed / 60;
  const durationMinutes = Math.min(elapsedMinutes, minutesToTarget);
  const reachedTarget = elapsedMinutes >= minutesToTarget;

  const minutesAtFullPower = Math.min(durationMinutes, minutesBeforeTaper);
  const minutesAtReducedPower = durationMinutes - minutesAtFullPower;
  const deliveredEnergyKwh = (minutesAtFullPower * chargingPowerKw + minutesAtReducedPower * reducedPowerKw) / 60;
  const energyKwh = reachedTarget
    ? targetEnergyKwh
    : Math.min(deliveredEnergyKwh, targetEnergyKwh);

  return {
    energyKwh,
    progressPct: reachedTarget ? 100 : Math.min(99, Math.floor(energyKwh / targetEnergyKwh * 100)),
    cost: Math.round(energyKwh * pricePerKwh * 100) / 100,
    durationMinutes,
    secondsToTarget: (minutesToTarget - durationMinutes) * 60 / simSpeed,
  };
}
