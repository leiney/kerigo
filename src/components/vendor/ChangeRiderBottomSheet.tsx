import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { productApi } from '@/lib/api';
import { BottomSheet, Button, Badge } from '@stackloop/ui';
import { motion } from 'motion/react';
import {
  Bike,
  User,
  Star,
  Clock,
  MapPin,
  ChevronDown,
  RotateCcw,
  Plus,
  Minus,
  CheckCircle2,
  X,
  Zap,
  Phone,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export interface ChangeRiderBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  order: any | null;
  onSuccess?: (updatedRider?: any) => void;
}

export const ChangeRiderBottomSheet: React.FC<ChangeRiderBottomSheetProps> = ({
  isOpen,
  onClose,
  order,
  onSuccess,
}) => {
  const queryClient = useQueryClient();

  const currentRider = order?.extraData?.rider;
  const currentRiderId = currentRider?.id || currentRider?.riderID || currentRider?.riderId;

  const [selectedRider, setSelectedRider] = useState<string>('');
  const [autoAssign, setAutoAssign] = useState<boolean>(false);
  const [pickupTime, setPickupTime] = useState<number>(5);
  const [note, setNote] = useState<string>('');
  const [showAllRiders, setShowAllRiders] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const latitude =
    order?.extraData?.vendor?.location?.latitude ||
    order?.extraData?.location?.latitude;
  const longitude =
    order?.extraData?.vendor?.location?.longitude ||
    order?.extraData?.location?.longitude;

  // Fetch nearby riders using the exact same API
  const { data: fetchedRiders = [], isLoading: isLoadingRiders } = useQuery<any[]>({
    queryKey: ['nearbyRiders', latitude, longitude, showAllRiders],
    queryFn: async () => {
      if (!latitude || !longitude) return [];
      const limit = showAllRiders ? 20 : 5;
      const response = await productApi.getAllRiders(latitude, longitude, 'motorbike', limit);
      console.log(`Fetched ${limit} Nearby Riders for Change Rider:`, response);
      return response || [];
    },
    enabled: isOpen && !!latitude && !!longitude,
  });

  const ridersList = Array.isArray(fetchedRiders) ? fetchedRiders : [];

  // Reset/sync state when sheet opens or order changes
  useEffect(() => {
    if (isOpen && order) {
      if (currentRiderId) {
        setSelectedRider(currentRiderId);
      } else {
        setSelectedRider('');
      }

      if (typeof currentRider?.estimatedPickupTime === 'number' && currentRider.estimatedPickupTime > 0) {
        setPickupTime(currentRider.estimatedPickupTime);
      } else {
        setPickupTime(5);
      }

      setNote('');
      setAutoAssign(false);
      setErrorMessage(null);
    }
  }, [isOpen, order, currentRiderId]);

  // Set default selection if none selected yet
  useEffect(() => {
    if (isOpen && ridersList.length > 0 && !selectedRider) {
      const matchCurrent = currentRiderId && ridersList.some((r: any) => (r.id || r.riderID || r.riderId) === currentRiderId);
      if (matchCurrent) {
        setSelectedRider(currentRiderId);
      } else {
        const firstId = ridersList[0].id || ridersList[0].riderID || ridersList[0].riderId;
        setSelectedRider(firstId);
      }
    }
  }, [isOpen, ridersList, selectedRider, currentRiderId]);

  const handleIncrementTime = () => {
    if (pickupTime < 60) setPickupTime((prev) => prev + 1);
  };

  const handleDecrementTime = () => {
    if (pickupTime > 1) setPickupTime((prev) => prev - 1);
  };

  const handleConfirmChange = async () => {
    if (!order) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const activeRider = autoAssign
        ? undefined
        : ridersList.find((r: any) => (r.id || r.riderID || r.riderId) === selectedRider);

      const riderObj = activeRider
        ? {
            id: activeRider.id || activeRider.riderID || activeRider.riderId,
            fullName: activeRider.fullName || activeRider.name || 'Rider',
            estimatedPickupTime: pickupTime,
            phoneNo: activeRider.phoneNo || activeRider.phoneNumber || undefined,
          }
        : undefined;

      const message = note || `Rider changed to ${riderObj?.fullName || 'auto-assigned rider'}.`;

      // Update order tracking status using the exact same API
      await productApi.updateOrderStatus(
        order.orderID,
        'on_the_way',
        message,
        note,
        undefined, // pickedUp parameter
        riderObj
      );

      // Invalidate queries so order lists update in real-time
      await queryClient.invalidateQueries({ queryKey: ['vendorOrders'] });
      await queryClient.invalidateQueries({ queryKey: ['vendorOrderDetail', order.orderID] });

      onSuccess?.(riderObj);
      onClose();
    } catch (err: any) {
      console.error('Failed to change rider:', err);
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Failed to update assigned rider. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!order) return null;

  const orderNo = order.orderNo || order.orderID?.slice(-6).toUpperCase();

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} className="max-h-[92vh]" animate={false}>
      <div className="pb-8 text-foreground max-h-[85vh] overflow-y-auto pr-1">
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center shrink-0">
              <RotateCcw className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">Change Rider</h3>
                <Badge variant="primary" className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full border-0">
                  #{orderNo}
                </Badge>
              </div>
              <p className="text-[11px] text-foreground/55 mt-0.5">
                Select a new rider to pick up and deliver this order.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-secondary transition-colors text-foreground/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Rider Card */}
        {currentRider && (
          <div className="bg-secondary/40 border border-border/60 rounded-xl p-3 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-foreground">
                    {currentRider.fullName || currentRider.name || 'Current Rider'}
                  </p>
                  <Badge variant="default" className="text-[9px] px-1.5 py-0.2 bg-foreground/10 text-foreground/70 font-semibold rounded border-0">
                    Current
                  </Badge>
                </div>
                <p className="text-[11px] text-foreground/50 mt-0.5">
                  {currentRider.phoneNo || 'No phone number'}
                  {currentRider.estimatedPickupTime ? ` • ETA ~${currentRider.estimatedPickupTime} mins` : ''}
                </p>
              </div>
            </div>
            {currentRider.phoneNo && (
              <a
                href={`tel:${currentRider.phoneNo}`}
                className="p-2 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                title="Call Current Rider"
                onClick={(e) => e.stopPropagation()}
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Select Rider Section */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2.5">
            <label className="text-xs font-bold text-foreground/70 uppercase tracking-wider">
              Available Nearby Riders
            </label>
            <button
              type="button"
              onClick={() => setAutoAssign(!autoAssign)}
              className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors ${
                autoAssign
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-primary/10 text-primary hover:bg-primary/20'
              }`}
            >
              <Zap className="w-3 h-3" />
              {autoAssign ? 'Auto-assigning' : 'Auto-assign'}
            </button>
          </div>

          {autoAssign ? (
            <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl flex items-center gap-3">
              <Zap className="w-5 h-5 text-primary shrink-0" />
              <div>
                <p className="text-xs font-bold text-foreground">Auto-assign Enabled</p>
                <p className="text-[11px] text-foreground/60 mt-0.5">
                  The system will automatically find and dispatch the closest available rider.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-border/60 shadow-xs overflow-hidden divide-y divide-border/50">
              {isLoadingRiders ? (
                <div className="p-6 text-center space-y-2">
                  <Loader2 className="w-5 h-5 text-primary animate-spin mx-auto" />
                  <p className="text-xs text-foreground/50 font-medium">Fetching nearby riders...</p>
                </div>
              ) : ridersList.length === 0 ? (
                <div className="p-6 text-center text-foreground/50 text-xs">
                  <Bike className="w-6 h-6 mx-auto mb-2 text-foreground/30" />
                  <p className="font-semibold">No nearby riders found</p>
                  <p className="text-[11px] text-foreground/40 mt-0.5">
                    Try using Auto-assign or try again shortly.
                  </p>
                </div>
              ) : (
                ridersList.map((rider: any) => {
                  const riderId = rider.id || rider.riderID || rider.riderId;
                  const riderName = rider.fullName || rider.name || 'Rider';
                  const rating = rider.rating || 5.0;
                  const totalOrders = rider.totalOrders || rider.ordersCount || 0;
                  const distance = rider.distance
                    ? typeof rider.distance === 'number'
                      ? `${rider.distance.toFixed(1)} km`
                      : rider.distance
                    : 'Nearby';
                  const eta = rider.durationMinutes
                    ? `~${rider.durationMinutes} mins`
                    : rider.eta || '~5 mins';
                  const isSelected = selectedRider === riderId;
                  const isCurrent = currentRiderId === riderId;

                  return (
                    <div
                      key={riderId}
                      onClick={() => setSelectedRider(riderId)}
                      className={`p-3.5 flex items-center gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-primary/5 border-l-4 border-l-primary'
                          : 'hover:bg-secondary/40 border-l-4 border-l-transparent'
                      }`}
                    >
                      <input
                        type="radio"
                        name="change-rider-radio"
                        value={riderId}
                        checked={isSelected}
                        onChange={() => setSelectedRider(riderId)}
                        className="w-4 h-4 text-primary border-border focus:ring-primary shrink-0"
                      />
                      <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                          <p className="font-bold text-xs text-foreground truncate">{riderName}</p>
                          {isCurrent && (
                            <Badge className="bg-foreground/10 text-foreground/70 text-[9px] font-semibold px-1.5 py-0.2 rounded">
                              Current
                            </Badge>
                          )}
                          {rider.recommended && (
                            <Badge
                              variant="success"
                              className="bg-primary/10 text-primary text-[9px] font-semibold px-1.5 py-0.2 rounded"
                            >
                              Recommended
                            </Badge>
                          )}
                          {rider.status === 'busy' && (
                            <Badge
                              variant="warning"
                              className="bg-warning/10 text-warning text-[9px] font-semibold px-1.5 py-0.2 rounded"
                            >
                              Busy
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-foreground/60">
                          <Star className="w-2.5 h-2.5 text-warning fill-warning" />
                          <span className="font-medium">{rating}</span>
                          <span>({totalOrders} orders)</span>
                          <span>•</span>
                          <span>{distance}</span>
                          <span>•</span>
                          <span>{eta}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {ridersList.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllRiders(!showAllRiders)}
                  className="w-full py-2.5 text-center text-primary text-xs font-semibold flex items-center justify-center gap-1 hover:bg-secondary/40 transition-colors"
                >
                  {showAllRiders ? 'Show fewer riders' : 'View more riders'}{' '}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllRiders ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Estimated Pickup Time Stepper */}
        <div className="bg-primary/5 rounded-xl p-3.5 border border-primary/10 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              <p className="text-xs font-bold text-foreground">Estimated Pickup Time</p>
            </div>
            <span className="text-xs font-bold text-primary">{pickupTime} mins</span>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-foreground/50">Ready for pickup in:</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDecrementTime}
                className="w-7 h-7 bg-white border border-border rounded-md flex items-center justify-center hover:bg-secondary transition-colors"
              >
                <Minus className="w-3.5 h-3.5 text-foreground" />
              </button>
              <div className="w-12 text-center">
                <span className="text-sm font-bold text-foreground">00:{pickupTime.toString().padStart(2, '0')}</span>
              </div>
              <button
                type="button"
                onClick={handleIncrementTime}
                className="w-7 h-7 bg-white border border-border rounded-md flex items-center justify-center hover:bg-secondary transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-foreground" />
              </button>
            </div>
          </div>
        </div>

        {/* Note to Rider */}
        <div className="mb-4">
          <label className="block text-xs font-bold text-foreground/60 mb-1.5">
            Note for new rider <span className="text-foreground/40 font-normal">(optional)</span>
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="E.g. Reassigned order, ready at counter..."
            maxLength={120}
            rows={2}
            className="w-full bg-white border border-border rounded-xl p-2.5 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
          />
          <p className="text-[10px] text-foreground/40 text-right mt-0.5">{note.length}/120</p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-3 bg-error/10 border border-error/20 rounded-xl flex items-start gap-2 text-error text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2">
          <Button
            onClick={handleConfirmChange}
            disabled={(!selectedRider && !autoAssign) || isSubmitting}
            className="w-full bg-primary hover:bg-primary/95 text-white font-bold py-3 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Updating Rider...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm & Change Rider</span>
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full border-border text-foreground/70 hover:bg-secondary/40 font-semibold py-2.5 text-xs"
          >
            Keep Current Rider
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
};
