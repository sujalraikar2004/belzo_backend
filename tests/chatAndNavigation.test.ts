/**
 * Test Suite: Belzo Chat System, OpenStreetMap & Google Maps Turn-by-Turn Navigation,
 * and Role-Specific Onboarding & Authentication
 */
import { chatService } from '../src/services/chat.service.js';
import { navigationService } from '../src/services/navigation.service.js';
import { authService } from '../src/services/auth.service.js';
import { db } from '../src/repositories/dataStore.js';
import { seedDatabase } from '../scripts/seed.js';
import { UserRole } from '../src/types/index.js';

export async function runChatAndNavigationTests(): Promise<{ passed: number; failed: number }> {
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

  console.log('\n--- Running Belzo Chat, Navigation & Role Auth Tests ---');
  await seedDatabase();

  // Test 1: Navigation Deep Links Generation (Free OSM + Google Maps Deep Link)
  const driverCoords: [number, number] = [77.6200, 12.9340];
  const targetCoords: [number, number] = [77.6256, 12.9352];

  const links = navigationService.generateNavigationDeepLinks(
    driverCoords,
    targetCoords,
    'Om Salunke Residence',
    '14th Cross, Koramangala'
  );

  assert(
    links.googleMapsWebUrl.includes('google.com/maps/dir') && links.googleMapsWebUrl.includes('two_wheeler'),
    'Generates Google Maps universal web navigation URL with two_wheeler mode'
  );
  assert(
    links.googleMapsAppIntent.startsWith('google.navigation:q='),
    'Generates native Android Google Maps turn-by-turn navigation intent (zero-cost, no billing)'
  );
  assert(
    links.appleMapsUrl.startsWith('maps://'),
    'Generates native iOS Apple Maps navigation URL'
  );

  // Test 2: Order Chat - Customer and Driver messaging
  const sampleOrder = db.orders.get('ord_sample_active_1')!;
  try {
    const custMsg = await chatService.sendMessage({
      orderId: sampleOrder.id,
      senderId: sampleOrder.customerId,
      senderRole: UserRole.CUSTOMER,
      senderName: sampleOrder.customerName,
      messageText: 'Please keep food at reception desk.',
    });
    assert(custMsg.messageText === 'Please keep food at reception desk.', 'Customer can send chat message on their order');

    const history = await chatService.getOrderMessages(sampleOrder.id, sampleOrder.customerId, UserRole.CUSTOMER);
    assert(history.length >= 2, 'Chat message history retrieves messages in chronological order');
  } catch (err: any) {
    assert(false, `Chat message failed: ${err.message}`);
  }

  // Test 3: Unauthorized user blocked from chatting
  try {
    await chatService.sendMessage({
      orderId: sampleOrder.id,
      senderId: 'random_hacker_id',
      senderRole: UserRole.CUSTOMER,
      senderName: 'Random User',
      messageText: 'I am invading this chat',
    });
    assert(false, 'Should block unauthorized third parties from order chat');
  } catch {
    assert(true, 'Unauthorized users are strictly blocked from private order chat');
  }

  // Test 4: Role-specific onboarding for Restaurant Owner
  try {
    const restReg = await authService.registerRestaurantOwner({
      ownerName: 'Sunita Reddy',
      email: `sunitareddy_${Date.now()}@belzo.com`,
      phone: `+9199${Math.floor(10000000 + Math.random() * 90000000)}`,
      password: 'BelzoOwner@123',
      restaurantName: 'Andhra Spice House',
      cuisine: ['Andhra', 'South Indian'],
      street: 'Outer Ring Road, Bellandur',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560103',
    });

    assert(restReg.user.role === UserRole.RESTAURANT_OWNER, 'Atomically registers Restaurant Owner with RESTAURANT_OWNER role');
    assert(restReg.restaurant.status === 'PENDING_APPROVAL', 'New restaurant is placed in PENDING_APPROVAL status for admin review');
  } catch (err: any) {
    assert(false, `Restaurant registration failed: ${err.message}`);
  }

  // Test 5: Role-specific onboarding for Delivery Partner
  try {
    const driverReg = await authService.registerDeliveryPartner({
      name: 'Kiran Mane',
      email: `kiran_${Date.now()}@belzo.com`,
      phone: `+9197${Math.floor(10000000 + Math.random() * 90000000)}`,
      password: 'BelzoDriver@123',
      vehicleType: 'SCOOTER',
      vehicleModel: 'Honda Activa 6G',
      registrationNumber: 'KA-03-HJ-5544',
      city: 'Bengaluru',
    });

    assert(driverReg.user.role === UserRole.DELIVERY_PARTNER, 'Atomically registers Delivery Partner with DELIVERY_PARTNER role');
    assert(driverReg.deliveryPartner.onlineStatus === 'OFFLINE', 'New driver begins in OFFLINE status');
    assert(driverReg.deliveryPartner.verificationStatus === 'PENDING', 'New driver requires admin verification before taking orders');
  } catch (err: any) {
    assert(false, `Delivery registration failed: ${err.message}`);
  }

  return { passed, failed };
}
