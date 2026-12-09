import { db } from '../src/repositories/dataStore.js';
import { deliveryRegionService } from '../src/services/deliveryRegion.service.js';

export function runDeliveryRegionTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;
  const assert = (condition: boolean, name: string) => {
    if (condition) {
      console.log(`  ✓ ${name}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${name}`);
      failed++;
    }
  };

  db.deliveryRegions.delete('active');
  assert(!deliveryRegionService.isDeliverable([77.65, 12.95]), 'Rejects delivery when no region is configured');
  deliveryRegionService.save([[
    [77.60, 12.90],
    [77.70, 12.90],
    [77.70, 13.00],
    [77.60, 13.00],
    [77.60, 12.90],
  ]], 'admin-test');

  assert(deliveryRegionService.isDeliverable([77.65, 12.95]), 'Accepts a point inside the active region');
  assert(!deliveryRegionService.isDeliverable([77.75, 12.95]), 'Rejects a point outside the active region');
  assert(deliveryRegionService.isDeliverable([77.60, 12.95]), 'Includes points on the region boundary');
  assert(deliveryRegionService.check([77.65, 12.95]).configured, 'Reports that a region is configured');

  try {
    deliveryRegionService.save([[[77.60, 12.90], [77.70, 12.90], [77.70, 13.00]]], 'admin-test');
    assert(false, 'Rejects an unclosed polygon');
  } catch {
    assert(true, 'Rejects an unclosed polygon');
  }

  db.deliveryRegions.delete('active');
  return { passed, failed };
}
