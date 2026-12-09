/**
 * Belzo Navigation & Maps Engine
 * Combines free OpenStreetMap (OSM) telemetry & OSRM routing with
 * zero-cost Google Maps Turn-by-Turn Mobile Navigation Deep Links.
 */
import { routingService } from './routing.service.js';

export interface NavigationLinks {
  googleMapsWebUrl: string;
  googleMapsAppIntent: string;
  appleMapsUrl: string;
  geoUri: string;
}

export interface NavigationTarget {
  name: string;
  address: string;
  coordinates: [number, number]; // [lng, lat]
}

export interface DeliveryNavigationPayload {
  orderId: string;
  orderNumber: string;
  currentDriverLocation: {
    coordinates: [number, number];
    updatedAt: string;
  };
  pickupRestaurant: NavigationTarget;
  dropoffCustomer: NavigationTarget;
  activeTarget: 'RESTAURANT' | 'CUSTOMER';
  osmRouting: {
    distanceKm: number;
    durationMinutes: number;
    source: 'OSRM' | 'HAVERSINE';
    coordinates: [number, number][];
    steps: { instruction: string; maneuverType: string; modifier?: string; streetName?: string; distanceMeters: number; durationSeconds: number; location: [number, number] }[];
  };
  deepLinks: {
    toRestaurant: NavigationLinks;
    toCustomer: NavigationLinks;
  };
}

export class NavigationService {
  /**
   * Generates free turn-by-turn mobile navigation deep links for Google Maps & native maps apps.
   * Completely cost-free (no Google Maps API billing or key required).
   */
  generateNavigationDeepLinks(
    driverCoords: [number, number],
    destCoords: [number, number],
    destinationName: string,
    destinationAddress: string
  ): NavigationLinks {
    const [driverLng, driverLat] = driverCoords;
    const [destLng, destLat] = destCoords;

    // 1. Google Maps Universal Web Link (works on iOS, Android & Desktop browsers)
    const googleMapsWebUrl = `https://www.google.com/maps/dir/?api=1&origin=${driverLat},${driverLng}&destination=${destLat},${destLng}&travelmode=two_wheeler&dir_action=navigate`;

    // 2. Google Maps Android App Intent (launches Google Maps in turn-by-turn navigation mode directly)
    const googleMapsAppIntent = `google.navigation:q=${destLat},${destLng}&mode=d`;

    // 3. Apple Maps Link (for iOS drivers)
    const appleMapsUrl = `maps://?saddr=${driverLat},${driverLng}&daddr=${destLat},${destLng}&dirflg=d`;

    // 4. Standard Geo URI (supported natively by Android & Linux mobile platforms)
    const geoUri = `geo:${destLat},${destLng}?q=${destLat},${destLng}(${encodeURIComponent(
      destinationName
    )})`;

    return {
      googleMapsWebUrl,
      googleMapsAppIntent,
      appleMapsUrl,
      geoUri,
    };
  }

  /**
   * Builds the complete navigation guidance payload for a delivery partner
   */
  async buildDeliveryNavigationGuidance(
    driverCoords: [number, number],
    order: any,
    currentStatus: string
  ): Promise<DeliveryNavigationPayload> {
    const isHeadingToRestaurant = [
      'DELIVERY_PARTNER_ASSIGNED', 'PARTNER_ACCEPTED', 'PARTNER_REACHED_RESTAURANT',
      'RESTAURANT_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP',
    ].includes(currentStatus);

    const activeTarget = isHeadingToRestaurant ? 'RESTAURANT' : 'CUSTOMER';
    const targetCoords: [number, number] = isHeadingToRestaurant
      ? order.pickupLocation.coordinates
      : order.deliveryAddress.location.coordinates;

    // OSM / OSRM free routing data
    const osmRouting = await routingService.calculateDetailedRoute(driverCoords, targetCoords);

    // Deep links to both pickup and dropoff
    const toRestaurantLinks = this.generateNavigationDeepLinks(
      driverCoords,
      order.pickupLocation.coordinates,
      order.restaurantName,
      order.restaurantName
    );

    const toCustomerLinks = this.generateNavigationDeepLinks(
      driverCoords,
      order.deliveryAddress.location.coordinates,
      order.customerName,
      `${order.deliveryAddress.street}, ${order.deliveryAddress.city}`
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      currentDriverLocation: {
        coordinates: driverCoords,
        updatedAt: new Date().toISOString(),
      },
      pickupRestaurant: {
        name: order.restaurantName,
        address: order.restaurantName,
        coordinates: order.pickupLocation.coordinates,
      },
      dropoffCustomer: {
        name: order.customerName,
        address: `${order.deliveryAddress.street}, ${order.deliveryAddress.city}`,
        coordinates: order.deliveryAddress.location.coordinates,
      },
      activeTarget,
      osmRouting,
      deepLinks: {
        toRestaurant: toRestaurantLinks,
        toCustomer: toCustomerLinks,
      },
    };
  }
}

export const navigationService = new NavigationService();
