import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Headphones,
  Phone,
  ChevronRight,
  Home,
  Shield,
  Navigation,
  Clock,
} from 'lucide-react';
import { Button } from '@stackloop/ui';
import { motion } from 'motion/react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import BottomNav from '../../components/BottomNav';
import PullToRefresh from '../../components/PullToRefresh';
import { productApi } from '../../../lib/api';
// Fix for default Leaflet marker icons
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Map route coordinates will be derived from API order data when available

// Custom marker icons
const createCustomIcon = (color: string) => {
  const html = `
    <div style="position: relative; width: 36px; height: 42px;">
      <div style="position: absolute; left: 50%; top: 0; transform: translateX(-50%); width: 36px; height: 36px; background: ${color}; border-radius: 50%; border: 3px solid white; box-shadow: 0 10px 20px rgba(0,0,0,0.18);"></div>
      <div style="position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 10px; height: 10px; background: ${color}; border-radius: 50%; border: 2px solid white;"></div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'custom-marker',
    iconSize: [36, 42],
    iconAnchor: [18, 42],
    popupAnchor: [0, -40],
  });
};

// Component to fit map bounds
function FitMapBounds({ bounds }: { bounds: L.LatLngBounds }) {
  const map = useMap();
  React.useEffect(() => {
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
  }, [bounds, map]);
  return null;
}

function MapReadyNotifier({ onReady }: { onReady: () => void }) {
  const map = useMap();
  React.useEffect(() => {
    if (map) {
      map.whenReady(onReady);
    }
  }, [map, onReady]);
  return null;
}

const formatOrderItems = (items: unknown, fallbackCount?: number): string => {
  if (typeof items === 'string') {
    return items;
  }

  if (Array.isArray(items)) {
    const count = items.length;
    if (count > 0) {
      return `${count} item${count === 1 ? '' : 's'}`;
    }
    if (fallbackCount != null && fallbackCount > 0) {
      return `${fallbackCount} item${fallbackCount === 1 ? '' : 's'}`;
    }
    return '';
  }

  if (items && typeof items === 'object') {
    if ('quantity' in items && typeof items.quantity === 'number' && items.quantity > 0) {
      return `${items.quantity} item${items.quantity === 1 ? '' : 's'}`;
    }
    return fallbackCount != null && fallbackCount > 0 ? `${fallbackCount} item${fallbackCount === 1 ? '' : 's'}` : '';
  }

  return '';
};

export const TrackOrder: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { orderId } = useParams();
  const [mapCenter, setMapCenter] = useState<L.LatLngExpression | null>(null);
  const [orderState, setOrderState] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMapReady, setIsMapReady] = useState(false);

  const resolvedOrderId = orderId ?? location.state?.orderId;

  const extractLatestRiderCoords = (order: any) => {
    const explicitLat = Number(
      order?.extraData?.rider?.lat ??
      order?.extraData?.rider?.location?.latitude ??
      order?.rider?.lat ??
      order?.rider?.location?.latitude
    );
    const explicitLng = Number(
      order?.extraData?.rider?.lng ??
      order?.extraData?.rider?.location?.longitude ??
      order?.rider?.lng ??
      order?.rider?.location?.longitude
    );
    if (!isNaN(explicitLat) && !isNaN(explicitLng) && explicitLat !== 0 && explicitLng !== 0) {
      return { lat: explicitLat, lng: explicitLng };
    }

    const coordinates = order?.extraData?.cordinates ?? order?.extraData?.coordinates ?? [];
    if (Array.isArray(coordinates) && coordinates.length > 0) {
      const latest = coordinates[coordinates.length - 1];
      const lat = Number(latest?.latitude);
      const lng = Number(latest?.longitude);
      if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
        return { lat, lng };
      }
    }

    return { lat: 0, lng: 0 };
  };

  const getRiderRouteCoordinates = (order: any): [number, number][] => {
    const coordinates = order?.extraData?.cordinates ?? order?.extraData?.coordinates ?? [];
    if (Array.isArray(coordinates) && coordinates.length > 0) {
      return coordinates
        .map((point: any) => [Number(point.latitude), Number(point.longitude)] as [number, number])
        .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0);
    }
    return [];
  };

  const refreshOrder = async () => {
    if (!resolvedOrderId) return;
    setIsRefreshing(true);
    try {
      const fetched = await productApi.getOrderDetails(resolvedOrderId);
      setOrderState(fetched);
      const riderCoords = extractLatestRiderCoords(fetched);
      if (riderCoords.lat !== 0 && riderCoords.lng !== 0) {
        setMapCenter([riderCoords.lat, riderCoords.lng]);
      } else if (fetched?.extraData?.vendor?.location) {
        setMapCenter([Number(fetched.extraData.vendor.location.latitude), Number(fetched.extraData.vendor.location.longitude)]);
      }
    } catch (e) {
      console.error('[TrackOrder] Failed to load order details:', e);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!resolvedOrderId) {
      setOrderState(null);
      setMapCenter(null);
      setIsLoading(false);
      return;
    }

    let mounted = true;
    setIsLoading(true);
    setIsMapReady(false);

    (async () => {
      try {
        const fetched = await productApi.getOrderDetails(resolvedOrderId);
        if (!mounted) return;
        setOrderState(fetched);

        const riderCoords = extractLatestRiderCoords(fetched);
        if (riderCoords.lat !== 0 && riderCoords.lng !== 0) {
          setMapCenter([riderCoords.lat, riderCoords.lng]);
        } else if (fetched?.extraData?.vendor?.location) {
          setMapCenter([Number(fetched.extraData.vendor.location.latitude), Number(fetched.extraData.vendor.location.longitude)]);
        }
      } catch (e) {
        console.error('[TrackOrder] Failed to load order details:', e);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [resolvedOrderId]);

  const getStatusBadgeStyles = (status: string) => {
    const s = status.toLowerCase().trim();
    if (s === 'received' || s === 'new' || s === 'pending') {
      return {
        pill: 'bg-yellow-50 text-yellow-700 border border-yellow-100',
        dot: 'bg-yellow-500',
      };
    }
    if (s === 'preparing') {
      return {
        pill: 'bg-amber-50 text-amber-600 border border-amber-100',
        dot: 'bg-amber-500',
      };
    }
    if (s === 'on the way' || s === 'on_the_way' || s === 'ongoing') {
      return {
        pill: 'bg-primary/10 text-primary border border-primary/20',
        dot: 'bg-primary',
      };
    }
    if (s === 'delivered' || s === 'completed') {
      return {
        pill: 'bg-green-50 text-green-700 border border-green-100',
        dot: 'bg-green-600',
      };
    }
    if (s === 'cancelled') {
      return {
        pill: 'bg-rose-50 text-rose-600 border border-rose-100',
        dot: 'bg-rose-500',
      };
    }
    return {
      pill: 'bg-gray-50 text-gray-600 border border-gray-100',
      dot: 'bg-gray-400',
    };
  };

  const formatStatus = (status: string | undefined): string => {
    if (!status) return 'New';
    const s = status.toLowerCase().trim();
    if (s === 'new' || s === 'pending') return 'Received';
    if (s === 'preparing') return 'Preparing';
    if (s === 'on_the_way' || s === 'on the way') return 'On the Way';
    if (s === 'delivered' || s === 'completed') return 'Delivered';
    if (s === 'cancelled') return 'Cancelled';
    return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  };

  const mapStatusToStepKey = (status: string): string => {
    const normalized = status.trim().toLowerCase();
    if (normalized === 'new' || normalized === 'pending') return 'confirmed';
    if (normalized === 'confirmed') return 'preparing';
    if (normalized.includes('prepare')) return 'preparing';
    if (normalized.includes('way') || normalized.includes('on the way') || normalized.includes('ongoing')) return 'on the way';
    if (normalized.includes('deliver') || normalized.includes('completed')) return 'delivered';
    return 'confirmed';
  };

  const getLatestStatus = (order: any): string => {
    if (order?.tracking && Array.isArray(order.tracking) && order.tracking.length > 0) {
      const latest = order.tracking[order.tracking.length - 1];
      if (latest && latest.status) {
        return latest.status;
      }
    }
    return order?.status ?? order?.orderStatus ?? 'new';
  };

  const buildFallbackOrderSteps = (orderObj: any): any[] => {
    const currentStep = mapStatusToStepKey(getLatestStatus(orderObj));
    const stepKeys = ['confirmed', 'preparing', 'on the way', 'delivered'];
    const displayLabels: Record<string, string> = {
      confirmed: 'Received',
      preparing: 'Preparing',
      'on the way': 'On the way',
      delivered: 'Delivered',
    };
    const currentIndex = stepKeys.indexOf(currentStep);

    return stepKeys.map((key, index) => {
      const isCompleted = index <= currentIndex;
      const isActive = index === currentIndex + 1 && currentIndex < stepKeys.length - 1;
      return {
        label: displayLabels[key],
        completed: isCompleted,
        active: isActive,
        time: '',
      };
    });
  };

  const getProgressWidth = (steps: any[]) => {
    const totalSteps = steps.length;
    if (totalSteps <= 1) return '0%';
    const completedCount = steps.filter(s => s.completed).length;
    if (completedCount === 0) return '0%';
    if (completedCount === totalSteps) return '75%';
    
    return `${((completedCount - 1) / (totalSteps - 1)) * 75}%`;
  };

  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasOrder = !!orderState;
  const order = orderState;

  const storeLat = Number(
    order?.extraData?.vendor?.location?.latitude ??
    order?.vendor?.location?.latitude ??
    order?.vendor?.locationDetails?.latitude ??
    order?.store?.location?.latitude ??
    0
  );
  const storeLng = Number(
    order?.extraData?.vendor?.location?.longitude ??
    order?.vendor?.location?.longitude ??
    order?.vendor?.locationDetails?.longitude ??
    order?.store?.location?.longitude ??
    0
  );

  const riderCoords = extractLatestRiderCoords(order);
  const riderLat = riderCoords.lat;
  const riderLng = riderCoords.lng;

  const destLat = Number(
    order?.extraData?.location?.latitude ??
    order?.deliveryAddress?.latitude ??
    order?.location?.latitude ??
    order?.locationDetails?.latitude ??
    0
  );
  const destLng = Number(
    order?.extraData?.location?.longitude ??
    order?.deliveryAddress?.longitude ??
    order?.location?.longitude ??
    order?.locationDetails?.longitude ??
    0
  );

  const store = {
    name: order?.extraData?.vendor?.name ?? order?.vendor?.name ?? 'Store',
    description: order?.extraData?.vendor?.location?.address ?? order?.vendor?.location?.address ?? 'Vendor pickup location',
    lat: !isNaN(storeLat) ? storeLat : 0,
    lng: !isNaN(storeLng) ? storeLng : 0,
  };

  const riderName =
    order?.extraData?.rider?.fullName ??
    order?.extraData?.rider?.name ??
    order?.rider?.fullName ??
    order?.rider?.name ??
    '';
  const riderPhone =
    order?.extraData?.rider?.phoneNo ??
    order?.extraData?.rider?.phone ??
    order?.rider?.phoneNo ??
    order?.rider?.phone ??
    null;
  const riderPickupTime = order?.extraData?.rider?.estimatedPickupTime ?? order?.rider?.estimatedPickupTime ?? null;
  const rider = {
    name: riderName,
    phone: riderPhone,
    pickupTime: typeof riderPickupTime === 'number' ? riderPickupTime : null,
    lat: riderLat,
    lng: riderLng,
  };

  const deliveryLocation = {
    label: order?.extraData?.location?.address ? 'Delivery Address' : 'Customer Address',
    description: order?.extraData?.location?.address ?? 'Customer delivery location',
    lat: !isNaN(destLat) ? destLat : 0,
    lng: !isNaN(destLng) ? destLng : 0,
  };

  const currentStepKey = mapStatusToStepKey(getLatestStatus(order));
  const stepKeysList = ['confirmed', 'preparing', 'on the way', 'delivered'];
  const orderCurrentIndex = stepKeysList.indexOf(currentStepKey);

  const routeCoordinates: [number, number][] = [];
  const riderRoute = getRiderRouteCoordinates(order);
  if (store.lat !== 0 && store.lng !== 0) routeCoordinates.push([store.lat, store.lng]);
  if (riderRoute.length) {
    riderRoute.forEach((point) => routeCoordinates.push(point));
  } else if (rider.lat !== 0 && rider.lng !== 0) {
    routeCoordinates.push([rider.lat, rider.lng]);
  }
  if (deliveryLocation.lat !== 0 && deliveryLocation.lng !== 0) {
    routeCoordinates.push([deliveryLocation.lat, deliveryLocation.lng]);
  }

  const latestRawStatus = (getLatestStatus(order) || '').toLowerCase();
  const orderStatus = formatStatus(latestRawStatus);
  const isOnTheWay = orderStatus === 'On the Way' || latestRawStatus === 'on_the_way' || latestRawStatus === 'on the way' || latestRawStatus === 'ongoing';
  const hasAssignedRider = Boolean(riderName && riderName.trim() && riderName.trim().toLowerCase() !== 'your rider');
  const shouldShowRider = hasAssignedRider && isOnTheWay;
  const eta = order?.deliveryDurationLength
    ? `${order.deliveryDurationLength} ${order.deliveryDurationType || 'days'}`
    : (order?.eta || '2 days');
  const statusDescription = orderState?.tracking && Array.isArray(orderState.tracking) && orderState.tracking.length > 0
    ? (orderState.tracking[orderState.tracking.length - 1]?.message ?? order?.statusDescription ?? '')
    : (order?.statusDescription ?? '');
  const itemCount = Array.isArray(order?.orderItems)
    ? order.orderItems.length
    : typeof order?.itemCount === 'number'
    ? order.itemCount
    : undefined;
  const orderItems = formatOrderItems(order?.orderItems ?? order?.items, itemCount);
  const orderTotal = typeof order?.total === 'number' ? `KES ${order.total.toLocaleString()}` : order?.total ?? '';
  const orderSteps = Array.isArray(order?.steps) && order.steps.length ? order.steps : buildFallbackOrderSteps(order);

  const mapBounds = routeCoordinates.length ? L.latLngBounds(routeCoordinates as [number, number][]) : null;

  return (
    <PullToRefresh onRefresh={refreshOrder}>
      <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-20">
        {/* --- Header --- */}
        <header className="px-4 pt-4 pb-2.5 flex items-center justify-between bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(-1)}
              className="p-2 -ml-2 rounded-full hover:bg-secondary transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </button>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <h1 className="text-[17px] font-bold text-foreground">Track Order</h1>
                {(() => {
                  const badgeStyles = getStatusBadgeStyles(orderStatus);
                  return (
                    <span className={`inline-flex items-center shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${badgeStyles.pill}`}>
                      <span className={`w-1 h-1 rounded-full mr-1 shrink-0 ${badgeStyles.dot}`}></span>
                      {orderStatus}
                    </span>
                  );
                })()}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-[11px] text-foreground/50">Order #{order?.orderNo ?? '—'}</p>
                {isOnTheWay && (
                  <>
                    <span className="text-foreground/30 text-[10px]">•</span>
                    <span className="text-[11px] font-semibold text-primary">
                      Arriving in {eta}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            className="flex items-center gap-2 text-foreground/70 hover:text-foreground transition-colors"
            aria-label="Help"
          >
            <Headphones className="w-5 h-5" />
          </button>
        </header>

        {/* --- Main Content --- */}
        <div className="px-2.5 space-y-2.5">
          {!hasOrder && !isLoading ? (
            <div className="bg-white rounded-3xl p-6 border border-border/50 shadow-sm text-center">
              <p className="text-sm font-semibold text-foreground">Order data unavailable</p>
              <p className="mt-2 text-xs text-foreground/60">
                Pull down to retry or go back and select another order.
              </p>
              <div className="mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-primary border-primary/20 hover:bg-primary/5 h-10 px-4 text-[12px] font-semibold cursor-pointer"
                  onClick={() => navigate(-1)}
                >
                  Back to orders
                </Button>
              </div>
            </div>
          ) : null}

          {/* --- Real Map Section --- */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="relative rounded-2xl overflow-hidden border border-border/50 shadow-sm h-105 bg-gray-50"
          >
            {isOnTheWay && (
              <div className="absolute top-3 left-3 right-3 z-10 bg-white/95 backdrop-blur-md rounded-2xl p-2.5 shadow-md border border-border/50 flex items-center justify-between pointer-events-auto">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] text-foreground/50 font-medium">Estimated arrival</p>
                    <p className="text-xs font-bold text-primary">Arriving in {eta}</p>
                  </div>
                </div>
                <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                  <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-primary animate-pulse" />
                  On the Way
                </span>
              </div>
            )}

            {isLoading ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-gray-50">
                <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-medium text-foreground/70">Loading map...</p>
              </div>
            ) : routeCoordinates.length > 0 ? (
              <>
                <MapContainer
                  center={mapCenter ?? [routeCoordinates[0]?.[0] ?? -1.2920656, routeCoordinates[0]?.[1] ?? 36.8219467]}
                  zoom={14}
                  scrollWheelZoom={false}
                  className="w-full h-full z-0"
                  zoomControl={false}
                  whenReady={() => setIsMapReady(true)}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <MapReadyNotifier onReady={() => setIsMapReady(true)} />

                  <Polyline positions={routeCoordinates} color="#3f940e" weight={4} opacity={0.8} dashArray="5, 5" />

                  {store.lat !== 0 && store.lng !== 0 && (
                    <Marker position={[store.lat, store.lng]} icon={createCustomIcon('#3f940e')}>
                      <Popup>
                        <div className="p-2">
                          <p className="font-bold text-sm">{store.name}</p>
                          <p className="text-xs text-gray-600">{store.description}</p>
                        </div>
                      </Popup>
                    </Marker>
                  )}

                  {rider.lat !== 0 && rider.lng !== 0 && (
                    <Marker position={[rider.lat, rider.lng]} icon={createCustomIcon('#3f940e')}>
                      <Popup>
                        <div className="p-2">
                          <p className="font-bold text-sm">Rider location</p>
                          <p className="text-xs text-gray-600">Live rider position</p>
                        </div>
                      </Popup>
                    </Marker>
                  )}

                  {deliveryLocation.lat !== 0 && deliveryLocation.lng !== 0 && (
                    <Marker position={[deliveryLocation.lat, deliveryLocation.lng]} icon={createCustomIcon('#3b82f6')}>
                      <Popup>
                        <div className="p-2">
                          <p className="font-bold text-sm">{deliveryLocation.label}</p>
                          <p className="text-xs text-gray-600">{deliveryLocation.description}</p>
                        </div>
                      </Popup>
                    </Marker>
                  )}

                  {mapBounds && <FitMapBounds bounds={mapBounds} />}
                </MapContainer>

                {!isMapReady && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 bg-gray-50/90 backdrop-blur-xs">
                    <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs font-medium text-foreground/70">Loading map...</p>
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-foreground/40 text-sm">
                Map unavailable
              </div>
            )}
          </motion.div>

          {shouldShowRider && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="bg-white rounded-2xl p-3 border border-border/50 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
                    {rider.name
                      ? rider.name
                          .split(' ')
                          .filter((part: string) => Boolean(part))
                          .slice(0, 2)
                          .map((part: string) => part[0].toUpperCase())
                          .join('')
                      : 'R'}
                  </div>
                  <div>
                    <p className="font-bold text-sm text-foreground">
                      {rider.name}
                    </p>
                    <p className="text-xs text-foreground/50">
                      Assigned rider
                    </p>
                    {rider.phone ? (
                      <p className="text-[11px] text-foreground/70 mt-1">Phone: {rider.phone}</p>
                    ) : null}
                  </div>
                </div>

                {rider.phone ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        window.location.href = `tel:${rider.phone}`;
                      }}
                      className="text-primary border-primary/20 hover:bg-primary/5 h-8 px-3 text-[11px] font-semibold gap-1 cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                      Call
                    </Button>
                  </div>
                ) : null}
              </div>
            </motion.div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white rounded-2xl p-3 border border-border/50 shadow-sm"
          >
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="font-bold text-sm text-foreground">Order Details</h3>
              <button
                onClick={() => navigate(`/customer/orders/${order?.orderID ?? order?.id ?? resolvedOrderId}`)}
                className="flex items-center gap-1 text-primary text-xs font-semibold hover:underline"
                type="button"
              >
                View Details
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-foreground/60">{orderItems || 'No order items available'}</p>
              <p className="text-sm font-bold text-foreground">{orderTotal || 'Total unavailable'}</p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="bg-white rounded-2xl p-3 border border-border/50 shadow-sm"
          >
            <div className="flex items-center justify-between">
              {orderSteps.map((step: any, index: number) => (
                <div key={index} className="flex flex-col items-center flex-1 relative">
                  <div className="relative z-10">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${
                        step.completed
                          ? 'bg-primary border-primary text-white'
                          : step.active
                          ? 'bg-white border-primary text-primary'
                          : 'bg-white border-border text-border-dark'
                      }`}
                    >
                      {step.completed ? (
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      ) : step.active ? (
                        <Navigation className="w-5 h-5" />
                      ) : (
                        <Home className="w-5 h-5" />
                      )}
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-semibold mt-2 ${
                      step.active || step.completed ? 'text-primary' : 'text-foreground/40'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="text-[10px] text-foreground/40 mt-0.5">{step.time}</span>

                  {index < (orderSteps.length - 1) && (
                    <div className="absolute top-5 left-[calc(50%+20px)] w-[calc(100%-40px)] h-0.5 -translate-y-1/2">
                      <div
                        className={`h-full rounded-full ${
                          index < orderCurrentIndex ? 'bg-primary' : 'bg-border'
                        }`}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-primary/5 border border-primary/10 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-primary/10 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center shrink-0 shadow-sm">
                <Shield className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold text-primary">Your order is safe with us</p>
                <p className="text-xs text-foreground/50 mt-0.5">We'll notify you when it's delivered</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-foreground/30" />
          </motion.div>
        </div>

        {/* --- Bottom Navigation --- */}
        <BottomNav />
      </div>
    </PullToRefresh>
  );
};