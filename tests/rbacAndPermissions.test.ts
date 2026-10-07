/**
 * Test Suite: Role-Based Access Control (RBAC) & Fine-Grained Permissions
 */
import { ADMIN_ROLE_PERMISSIONS, getPermissionsForUser } from '../src/constants/permissions.js';
import { AdminRole, UserRole } from '../src/types/index.js';

export function runRbacTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  console.log('\n--- Running RBAC & Permissions Matrix Tests ---');

  // Test 1: Super Admin has all permissions including settlements and audit
  const superAdminPerms = getPermissionsForUser(UserRole.ADMIN, AdminRole.SUPER_ADMIN);
  assert(superAdminPerms.includes('refunds.process'), 'Super Admin has refunds.process');
  assert(superAdminPerms.includes('settlements.process'), 'Super Admin has settlements.process');
  assert(superAdminPerms.includes('audit.view'), 'Super Admin has audit.view');

  // Test 2: Analyst cannot process refunds
  const analystPerms = getPermissionsForUser(UserRole.ADMIN, AdminRole.ANALYST);
  assert(analystPerms.includes('analytics.view'), 'Analyst has analytics.view');
  assert(!analystPerms.includes('refunds.process'), 'Analyst does NOT have refunds.process');
  assert(!analystPerms.includes('restaurants.approve'), 'Analyst does NOT have restaurants.approve');

  // Test 3: Customer permissions are restricted
  const customerPerms = getPermissionsForUser(UserRole.CUSTOMER);
  assert(customerPerms.includes('orders.view'), 'Customer has orders.view');
  assert(!customerPerms.includes('restaurants.approve'), 'Customer does NOT have restaurants.approve');
  assert(!customerPerms.includes('delivery.assign'), 'Customer does NOT have delivery.assign');

  // Test 4: Restaurant Owner cannot manage system admins
  const restaurantPerms = getPermissionsForUser(UserRole.RESTAURANT_OWNER);
  assert(restaurantPerms.includes('catalog.create'), 'Restaurant Owner has catalog.create');
  assert(!restaurantPerms.includes('admins.manage'), 'Restaurant Owner does NOT have admins.manage');

  return { passed, failed };
}
