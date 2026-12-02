// -----------------------------------------------------------------------------
// The integration wired to the fake Gladys of the SDK and to the fake Pushcut.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { API_KEY, createFakePushcut } from './fakePushcut.js';

export const BASE_CONFIG = { api_key: API_KEY, language: 'en' };

export async function createWorld({
  config = BASE_CONFIG,
  pushcut = createFakePushcut(),
  connect = true,
  devices,
} = {}) {
  const gladys = createFakeGladys({ config, ...(devices ? { devices } : {}) });
  const clock = { time: Date.parse('2026-12-02T10:00:00Z') };
  const app = registerHandlers(gladys, { request: pushcut.request, now: () => clock.time });
  if (connect) {
    await gladys.connect();
  }
  return { gladys, fake: gladys.fake, pushcut, clock, app };
}

/** The user adds every discovered device in Gladys (the SDK keeps gladys.devices). */
export async function addDiscovered(world) {
  const devices = world.fake.discoveredDevices.map((device, index) => ({
    ...device,
    id: `device-${index}`,
    selector: `pushcut-${index}`,
  }));
  world.fake.devices = devices;
  for (const device of devices) {
    await world.fake.deviceCreated(device);
  }
  return devices;
}
