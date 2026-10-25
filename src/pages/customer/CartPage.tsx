import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, BottomSheet, Input } from '@stackloop/ui';
import {
  ArrowLeft, Trash2, Minus, Plus, ShoppingBag, Truck, Percent, MapPin, ChevronRight, Home, User, Paperclip, Upload, X, CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import BottomNav from '../../components/BottomNav';
import { selectCartCount, selectCartTotal, useCartStore } from '../../store/cartStore';
import { useAuth } from '../../context/AuthContext';
import { customerApi, productApi, transactionApi, VendorsApi } from '../../../lib/api';
import type { LocationDetails } from '../../../lib/types';
import { openPaystackPopup } from '../../lib/paystack';
import { StatusModal } from '../../components/shared/StatusModal';
import { ImageWithFallback } from '../../components/shared/ImageWithFallback';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildFlattenedFormData } from '../../lib/multipart';
import { savePrescriptionImages, loadPrescriptionImages, clearPrescriptionImages } from '../../lib/prescriptionStorage';

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, getStoredUser } = useAuth();

  const cartItems = useCartStore((state) => state.items);
  const pickupLocation = useCartStore((state) => state.pickupLocation);
  const increaseItem = useCartStore((state) => state.increaseItem);
  const decreaseItem = useCartStore((state) => state.decreaseItem);
  const removeItem = useCartStore((state) => state.removeItem);
  const clearCart = useCartStore((state) => state.clearCart);
  const vendorId = useCartStore((state) => state.vendorId);
  const vendorName = useCartStore((state) => state.vendorName);

  const [orderNotes, setOrderNotes] = useState('');
  const [isPrescriptionExpanded, setIsPrescriptionExpanded] = useState(false);
  const [prescriptionImages, setPrescriptionImages] = useState<File[]>([]);
  const [prescriptionPreviews, setPrescriptionPreviews] = useState<string[]>([]);
  const [checkoutFullName, setCheckoutFullName] = useState('');
  const [checkoutPhoneNo, setCheckoutPhoneNo] = useState('');
  const [showCheckoutDetailsSheet, setShowCheckoutDetailsSheet] = useState(false);
  const [contactNameError, setContactNameError] = useState('');
  const [contactPhoneError, setContactPhoneError] = useState('');
  const [dropoffLocation, setDropoffLocation] = useState<LocationDetails | null>(null);
  const [shippingInfo, setShippingInfo] = useState<{
    vehicleType: string;
    distanceKm: number;
    estimatedTime: string;
    deliveryFee: number;
    serviceCharge: number;
    charges: number;
  } | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [hasAttemptedCheckout, setHasAttemptedCheckout] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutLoadingText, setCheckoutLoadingText] = useState('Processing...');
  const [pendingOrderInfo, setPendingOrderInfo] = useState<{
    orderNo: string;
    orderTotal: number;
    customerInfo: { name: string; phoneNo: string; email: string; country: string };
  } | null>(null);
  const [statusSheet, setStatusSheet] = useState<{
    isOpen: boolean;
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
    onAction?: () => void;
  }>({
    isOpen: false,
    type: 'success',
    title: '',
    message: '',
  });

  // load prescription images from IndexedDB on mount
  useEffect(() => {
    const loadSavedPrescriptions = async () => {
      const savedImages = await loadPrescriptionImages();
      if (savedImages && savedImages.length > 0) {
        setPrescriptionImages(savedImages);
        const previews = savedImages.map((file) => URL.createObjectURL(file));
        setPrescriptionPreviews(previews);
      }
    };
    loadSavedPrescriptions();
  }, []);

  // Auto-submit order if returning from login with pending checkout
  useEffect(() => {
    const hasPendingCheckout = sessionStorage.getItem('pending-checkout') === 'true';
    
    if (hasPendingCheckout && isAuthenticated && cartItems.length > 0 && !checkoutLoading) {
      sessionStorage.removeItem('pending-checkout');
      // delay kidogo
      setTimeout(() => {
        void handleCheckout();
      }, 500);
    }
  }, [isAuthenticated, cartItems.length, checkoutLoading]);

  const { data: vendorDetails } = useQuery<any>({
    queryKey: ['vendorDetails', vendorId || cartItems[0]?.vendorId],
    queryFn: async () => {
      const activeId = vendorId || cartItems[0]?.vendorId;
      if (!activeId) {
        throw new Error('No vendor ID provided');
      }
      return VendorsApi.getVendorsDetails(activeId);
    },
    enabled: !!(vendorId || cartItems[0]?.vendorId),
  });

  const isPharmaceutical = useMemo(() => {
    if (!vendorDetails) return false;
    const businessType = (
      vendorDetails.businessType ||
      vendorDetails.organizationInfo?.businessType ||
      vendorDetails.otherInfo?.organizationInfo?.businessType ||
      vendorDetails.otherInfo?.businessType ||
      vendorDetails.vendor?.businessType ||
      vendorDetails.vendor?.category ||
      ''
    ).toLowerCase();

    return (
      businessType.includes('pharm') ||
      businessType.includes('clinic') ||
      businessType.includes('hospital') ||
      businessType.includes('medical')
    );
  }, [vendorDetails]);

  const handlePrescriptionFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newFiles = Array.from(files);
    const updatedImages = [...prescriptionImages, ...newFiles];
    setPrescriptionImages(updatedImages);

    const newPreviews = newFiles.map((file) => URL.createObjectURL(file));
    setPrescriptionPreviews((prev) => [...prev, ...newPreviews]);

    // Save to IndexedDB
    savePrescriptionImages(updatedImages);
  };

  const removePrescriptionImage = async (index: number) => {
    URL.revokeObjectURL(prescriptionPreviews[index]);
    const updatedImages = prescriptionImages.filter((_, i) => i !== index);
    setPrescriptionImages(updatedImages);
    setPrescriptionPreviews((prev) => prev.filter((_, i) => i !== index));
    
    // Update IndexedDB
    if (updatedImages.length > 0) {
      await savePrescriptionImages(updatedImages);
    } else {
      await clearPrescriptionImages();
    }
  };

  useEffect(() => {
    return () => {
      prescriptionPreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [prescriptionPreviews]);

  const subtotal = selectCartTotal(cartItems);
  const cartCount = selectCartCount(cartItems);
  const currentFullName = checkoutFullName || (isAuthenticated ? (user?.fullName ?? (user as any)?.name ?? '') : '');
  const currentPhoneNo = checkoutPhoneNo || (isAuthenticated ? (user?.phoneNo ?? (user as any)?.phone ?? '') : '');
  const missingContactInfo = !currentFullName.trim() || !currentPhoneNo.trim();

  const dropoffLocationError = !dropoffLocation ? 'Delivery location is required.' : '';
  const deliveryFee = shippingInfo?.deliveryFee ?? 0;
  const serviceFee = shippingInfo?.serviceCharge ?? 0;
  const total = subtotal + (shippingInfo?.charges ?? 0);

  const getLocationFromUser = (userData: typeof user): LocationDetails | null => {
    if (!userData) return null;
    const rawLocation =
      (userData as any).extraData?.location ||
      (userData as any).location ||
      (userData as any).locationDetails ||
      (userData as any).otherData?.location ||
      null;

    if (!rawLocation || typeof rawLocation.latitude !== 'number' || typeof rawLocation.longitude !== 'number') {
      return null;
    }

    return {
      latitude: rawLocation.latitude,
      longitude: rawLocation.longitude,
      address: rawLocation.address ?? rawLocation.location ?? '',
      city: rawLocation.city ?? '',
      country: rawLocation.country ?? '',
      postalCode: rawLocation.postalCode ?? rawLocation.postcode ?? '',
    };
  };

  useEffect(() => {
    const state = location.state as { locationDetails?: LocationDetails } | null;
    if (state?.locationDetails) {
      setDropoffLocation(state.locationDetails);
      try {
        localStorage.setItem('checkout-dropoff-location', JSON.stringify(state.locationDetails));
      } catch {
        // nitaignore ignore localStorage errors
      }
      return;
    }

    const profileUser = isAuthenticated ? user ?? getStoredUser() : null;
    const profileLocation = profileUser ? getLocationFromUser(profileUser) : null;

    if (profileLocation) {
      setDropoffLocation(profileLocation);
      return;
    }

    try {
      const stored = localStorage.getItem('checkout-dropoff-location');
      if (stored) {
        const parsed = JSON.parse(stored) as LocationDetails;
        if (parsed?.latitude && parsed?.longitude) {
          setDropoffLocation(parsed);
        }
      }
    } catch {
      //nitaignore ignore invalid storage
    }
  }, [location.state, isAuthenticated, user, getStoredUser]);

  const calculateShipping = async () => {
    if (!pickupLocation || !dropoffLocation) {
      setShippingInfo(null);
      return;
    }

    setShippingLoading(true);
    setShippingError(null);

    try {
      const response = await customerApi.calculateShippingRate({
        pickupLocation: {
          latitude: pickupLocation.latitude,
          longitude: pickupLocation.longitude,
        },
        dropoffLocation: {
          latitude: dropoffLocation.latitude,
          longitude: dropoffLocation.longitude,
        },
        vehicleType: 'motorbike',
      });

      setShippingInfo(response);
    } catch (err: any) {
      setShippingError(err?.message ?? 'Unable to calculate shipping rates.');
      setShippingInfo(null);
    } finally {
      setShippingLoading(false);
    }
  };

  useEffect(() => {
    calculateShipping();
  }, [pickupLocation?.latitude, pickupLocation?.longitude, dropoffLocation?.latitude, dropoffLocation?.longitude]);

  
  const isCheckoutEnabled = !!subtotal && !!dropoffLocation && !!pickupLocation && !checkoutLoading;

  const triggerPaystackPayment = async (
    orderNo: string,
    orderTotal: number,
    customerData: { name: string; phoneNo: string; email: string; country: string }
  ) => {
    setCheckoutLoading(true);
    setCheckoutLoadingText('Initiating payment...');

    try {
      const deliveryFee = Math.round(Number(shippingInfo?.charges ?? 0) * 100) / 100;
      const formattedItems = [
        ...cartItems.map((item) => {
          const qty = Math.max(1, Number(item.quantity || 1));
          const name = qty > 1 ? `${qty}x ${item.name}` : item.name;
          const linePrice = Math.round(Number(item.price) * qty * 100) / 100;
          return { name, price: linePrice };
        }),
        ...(deliveryFee > 0 ? [{ name: 'Shipping Fee', price: deliveryFee }] : []),
      ];

      const paymentData = {
        currency: 'KES',
        callbackURL: window.location.origin + '/customer/orders',
        paymentMethod: 'paystack',
        customerInfo: {
          name: String(customerData.name || '').trim() || 'Customer',
          phoneNo: String(customerData.phoneNo || '').trim(),
          email: String(customerData.email || '').trim(),
          country: String(customerData.country || 'Kenya').trim(),
        },
        transactionInfo: {
          amount: Math.round(orderTotal * 100) / 100,
          items:
            formattedItems.length > 0
              ? formattedItems
              : [{ name: `Order #${orderNo}`, price: Math.round(orderTotal * 100) / 100 }],
          accountReference: orderNo,
          digitalTransactionType: 'order',
        },
      };

      const initPaymentRes = await transactionApi.initiate(paymentData);
      console.log('Payment initialized:', initPaymentRes);

      const info = initPaymentRes?.info || (initPaymentRes as any)?.data || initPaymentRes || {};
      const accessCode = info.accessCode 
      const publicKey = info.publicKey ;
      const initReference = info.reference ;
      const payEmail = info.email || customerData.email;

      if (accessCode || publicKey) {
        setCheckoutLoadingText('Opening Paystack...');
        setCheckoutLoading(false);
        await openPaystackPopup({
          publicKey,
          accessCode,
          reference: initReference,
          email: payEmail,
          amount: orderTotal,
          currency: 'KES',
          onSuccess: async (paystackCallbackRes) => {
            const receiptNo = paystackCallbackRes?.reference || initReference;
            setCheckoutLoading(true);
            setCheckoutLoadingText('Verifying payment...');
            try {
              const verifyRes = await transactionApi.verify(receiptNo);
              console.log('Transaction verified:', verifyRes);

              setPendingOrderInfo(null);
              setStatusSheet({
                isOpen: true,
                type: 'success',
                title: 'Order & Payment Complete!',
                message: `Order #${orderNo} has been placed and payment has been verified successfully.`,
                onAction: async () => {
                  setStatusSheet((prev) => ({ ...prev, isOpen: false }));
                  clearCart();
                  setOrderNotes('');
                  setPrescriptionImages([]);
                  setPrescriptionPreviews([]);
                  setShippingInfo(null);
                  await clearPrescriptionImages();
                  void queryClient.invalidateQueries({ queryKey: ['customerLatestOrder'] });
                  void queryClient.invalidateQueries({ queryKey: ['customerPastOrders'] });
                  navigate('/customer/orders');
                },
              });
            } catch (verifyErr: any) {
              console.error('Payment verification failed:', verifyErr);
              setStatusSheet({
                isOpen: true,
                type: 'error',
                title: 'Verification Failed',
                message: verifyErr?.message || 'Payment verification failed. Please contact support.',
                onAction: () => setStatusSheet((prev) => ({ ...prev, isOpen: false })),
              });
            } finally {
              setCheckoutLoading(false);
            }
          },
          onClose: () => {
            setPendingOrderInfo({
              orderNo,
              orderTotal,
              customerInfo: customerData,
            });
            setStatusSheet({
              isOpen: true,
              type: 'info',
              title: 'Payment Pending',
              message: `Order #${orderNo} was created successfully, but payment was not completed. You can retry payment below`,
              onAction: () => setStatusSheet((prev) => ({ ...prev, isOpen: false })),
            });
          },
          onError: (err) => {
            console.error('Paystack popup error:', err);
            setPendingOrderInfo({
              orderNo,
              orderTotal,
              customerInfo: customerData,
            });
            setStatusSheet({
              isOpen: true,
              type: 'error',
              title: 'Payment Interrupted',
              message: err.message || 'Payment initiation failed. You can retry below.',
              onAction: () => setStatusSheet((prev) => ({ ...prev, isOpen: false })),
            });
          },
        });
      } else {
        setStatusSheet({
          isOpen: true,
          type: 'success',
          title: 'Order Placed!',
          message: 'Your order has been submitted successfully.',
          onAction: async () => {
            setStatusSheet((prev) => ({ ...prev, isOpen: false }));
            clearCart();
            setOrderNotes('');
            setPrescriptionImages([]);
            setPrescriptionPreviews([]);
            setShippingInfo(null);
            await clearPrescriptionImages();
            void queryClient.invalidateQueries({ queryKey: ['customerLatestOrder'] });
            void queryClient.invalidateQueries({ queryKey: ['customerPastOrders'] });
            navigate('/customer/orders');
          },
        });
      }
    } catch (err: any) {
      console.error('Payment initiation error:', err);
      setPendingOrderInfo({
        orderNo,
        orderTotal,
        customerInfo: {
          name: String(customerData.name || '').trim(),
          phoneNo: String(customerData.phoneNo || '').trim(),
          email: String(customerData.email || '').trim(),
          country: String(customerData.country || 'Kenya').trim(),
        },
      });

      const backendMsg = err?.response?.data?.error?.message || err?.response?.data?.message;
      const details = err?.response?.data?.error?.details || err?.response?.data?.details;
      let message = backendMsg || err?.message || 'Could not initiate payment. You can retry below.';
      if (Array.isArray(details) && details.length > 0) {
        const detailStr = details
          .map((d: any) => `${d.path ? d.path + ': ' : ''}${d.message}`)
          .join(', ');
        message = `${message} (${detailStr})`;
      }

      setStatusSheet({
        isOpen: true,
        type: 'error',
        title: 'Payment Initiation Error',
        message,
        onAction: () => setStatusSheet((prev) => ({ ...prev, isOpen: false })),
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleCheckout = async () => {
    setHasAttemptedCheckout(true);

    if (!dropoffLocation) {
      return;
    }

    if (missingContactInfo) {
      setShowCheckoutDetailsSheet(true);
      return;
    }

    if (!pickupLocation || !shippingInfo) {
      return;
    }

    if (pendingOrderInfo) {
      await triggerPaystackPayment(
        pendingOrderInfo.orderNo,
        pendingOrderInfo.orderTotal,
        pendingOrderInfo.customerInfo
      );
      return;
    }

    setCheckoutLoading(true);
    setCheckoutLoadingText('Submitting order...');

    const payload = {
      fullName: currentFullName,
      phoneNo: currentPhoneNo,
      location: dropoffLocation,
      channel: 'sms',
      order: {
        orderNo: '',
        customer: {
          name: currentFullName,
        },
        orderDate: new Date().toISOString(),
        tax: 0,        
        subTotal: subtotal,
        total: subtotal + shippingInfo.charges,
        shippingCharges: shippingInfo.charges,
        orderItems: cartItems.map((item) => ({
          productID: item.productID ?? item.id,
          variantID: item.variantID ?? item.productID ?? item.id,
          quantity: item.quantity,
          taxes: [],
          itemTax: 0,
        })),
        paymentStatus: 'pending',
        paymentMethod: 'mpesa',
        orderStatus: 'new',
        extraData: {
          orderNotes,
          paymentInfo: {
            phoneNo: currentPhoneNo,
            receiptNo: '',
            accountReference: '',
          },
          vendor: {
            id: vendorId || cartItems[0]?.vendorId || 'id',
            name: vendorName || cartItems[0]?.vendorName || 'VENDOR_NAME',
          },
          ...(isPharmaceutical && prescriptionImages.length > 0 ? { images: prescriptionImages } : {}),
        },
      },
    };

    try {
      const formData = buildFlattenedFormData(payload);
      const response = await productApi.submitSignupOrder(formData); 

      console.log('Signup order submitted:', response);

      const orderNo = String(response?.order?.orderNo || '');
      const orderTotal = response?.order?.total ?? (subtotal + shippingInfo.charges);
      const customerData = {
        name: String(response?.user?.fullName || currentFullName || '').trim() || 'Customer',
        phoneNo: String(response?.user?.phoneNo || currentPhoneNo || '').trim(),
        email: String(response?.user?.email || `${currentPhoneNo}@kerigo.ke`).trim(),
        country: String(dropoffLocation?.country || 'Kenya').trim(),
      };

      await triggerPaystackPayment(orderNo, orderTotal, customerData);

    } catch (err: any) {
      if (!isAuthenticated) {
        if (prescriptionImages.length > 0) {
          await savePrescriptionImages(prescriptionImages);
        }
        sessionStorage.setItem('pending-checkout', 'true');
        navigate('/login', { 
          state: { 
            from: { pathname: '/cart' },
            phoneNumber: currentPhoneNo 
          } 
        });
        return;
      }
      console.log(err);      
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (!cartItems.length) {
    return (
      <div className="h-dvh overflow-hidden flex flex-col bg-white text-foreground font-sans antialiased">
        <div className="shrink-0 px-5 pt-6 pb-4">
          <div className="flex items-start justify-between mb-2">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => navigate(-1)}
              className="p-2 -ml-2 rounded-full hover:bg-secondary transition-colors"
            >
              <ArrowLeft className="w-6 h-6 text-foreground" />
            </motion.button>
          </div>
          <h1 className="text-2xl font-bold text-foreground">Your Cart</h1>
          <p className="text-sm text-foreground/60 mt-1">Your selected items will appear here.</p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-24 flex items-center justify-center">
          <div className="w-full max-w-sm bg-white border border-border rounded-3xl p-6 text-center shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-foreground">Your cart is empty</h2>
            <p className="text-sm text-foreground/60 mt-2">Go back to a store and add items to continue.</p>
            <Button className="mt-5 w-full h-12 rounded-2xl font-bold" onClick={() => navigate('/')}>
              Continue Shopping
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-white text-foreground font-sans antialiased">
      <div className="shrink-0 px-5 pt-6 pb-4">
        {/* Row 1: Back Arrow & Clear Button */}
        <div className="flex items-start justify-between mb-2">
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-full hover:bg-secondary transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-foreground" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={clearCart}
            className="flex flex-col items-center gap-1 text-error/70 hover:text-error transition-colors"
          >
            <Trash2 className="w-5 h-5" />
            <span className="text-xs font-medium">Clear</span>
          </motion.button>
        </div>

        {/* Row 2 & 3: Title & Subtitle */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold text-foreground">Your Cart</h1>
          <p className="text-sm text-foreground/60 mt-1">Review your items and proceed to checkout</p>
        </motion.div>
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto px-5 pb-36">
        <div className="space-y-4">
          <div className="space-y-4">
            <AnimatePresence>
              {cartItems.map((item, index) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ delay: index * 0.05 }}
                  className="relative bg-white border border-border rounded-2xl p-4 flex gap-4 items-start"
                >
                  <div className="w-24 h-28 rounded-lg border border-border overflow-hidden shrink-0 bg-secondary flex items-center justify-center">
                    <ImageWithFallback
                      src={item.image}
                      fallbackSrc="/logo.png"
                      alt={item.name}
                      className="w-full h-full object-contain"
                      containerClassName="w-full h-full"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-2">
                    <h3 className="font-bold text-base text-foreground leading-tight">{item.name}</h3>
                    <div className="flex items-center gap-1">
                      <ShoppingBag className="w-3.5 h-3.5 text-primary" />
                      <span className="text-xs text-foreground/60">{item.store}</span>
                    </div>
                    <p className="text-sm text-primary font-semibold">KES {item.price.toLocaleString()} each</p>

                    <div className="flex items-center justify-between mt-1">
                      <div className="flex items-center gap-2 bg-primary/5 rounded-xl">
                        <motion.button
                          whileTap={{ scale: 0.9 }}
                          onClick={() => decreaseItem(item.id)}
                          className="w-8 h-8 flex items-center justify-center text-primary hover:bg-primary/10 rounded-lg transition-colors"
                        >
                          <Minus className="w-4 h-4" />
                        </motion.button>
                        <span className="w-8 text-center font-bold text-foreground text-sm">{item.quantity}</span>
                        <motion.button
                          whileTap={{ scale: 0.9 }}
                          onClick={() => increaseItem(item.id)}
                          className="w-8 h-8 flex items-center justify-center text-primary hover:bg-primary/10 rounded-lg transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </motion.button>
                      </div>
                      <span className="font-bold text-foreground text-sm">KES {(item.price * item.quantity).toLocaleString()}</span>
                    </div>
                  </div>

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={() => removeItem(item.id)}
                    className="absolute top-4 right-4 p-2 text-foreground/40 hover:text-error hover:bg-error/5 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>


          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white border border-border rounded-2xl p-4"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 bg-primary/5 rounded-full flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-primary font-semibold mb-0.5">Delivery location</p>
                    <p className="text-sm font-bold text-foreground truncate">
                      {dropoffLocation
                        ? dropoffLocation.address || `${dropoffLocation.city || ''}${dropoffLocation.city && dropoffLocation.country ? ', ' : ''}${dropoffLocation.country || ''}`
                        : 'No delivery location selected'}
                    </p>
                    <p className="text-xs text-foreground/60 mt-1 truncate">
                      {dropoffLocation
                        ? [dropoffLocation.city, dropoffLocation.country].filter(Boolean).join(', ')
                        : 'Select a dropoff location before checkout.'}
                    </p>
                  </div>
                </div>

                {dropoffLocation ? (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => navigate('/vendor/location-picker', { state: { returnTo: '/cart', locationDetails: dropoffLocation } })}
                    className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/15 transition-colors"
                    aria-label="Change delivery location"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </motion.button>
                ) : null}
              </div>

              {!dropoffLocation ? (
                <Button
                  variant="outline"
                  className="w-full border-border hover:bg-secondary text-foreground font-bold py-3.5 text-sm gap-2"
                  onClick={() => navigate('/vendor/location-picker', { state: { returnTo: '/cart', locationDetails: dropoffLocation } })}
                >
                  <ChevronRight className="w-5 h-5" />
                  Pick Delivery Location
                </Button>
              ) : null}

              {hasAttemptedCheckout && !dropoffLocation ? (
                <p className="text-xs text-error">{dropoffLocationError}</p>
              ) : null}
            </div>
          </motion.div>


          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-white border border-border rounded-2xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-primary/5 rounded-lg flex items-center justify-center">
                  <Truck className="w-4 h-4 text-primary" />
                </div>
                <span className="text-sm text-foreground/70">Delivery Fee</span>
              </div>
              <span className="font-semibold text-foreground">KES {deliveryFee.toLocaleString()}</span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-primary/5 rounded-lg flex items-center justify-center">
                  <Percent className="w-4 h-4 text-primary" />
                </div>
                <span className="text-sm text-foreground/70">Service Fee</span>
              </div>
              <span className="font-semibold text-foreground">KES {serviceFee.toLocaleString()}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground/70">Distance</span>
              <span className="text-sm font-semibold text-foreground">{shippingInfo ? `${shippingInfo.distanceKm.toFixed(1)} km` : '-'}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground/70">ETA</span>
              <span className="text-sm font-semibold text-foreground">{shippingInfo?.estimatedTime ?? '-'}</span>
            </div>

            <div className="border-t border-border pt-3 mt-3">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-foreground">Total</span>
                <span className="text-lg font-bold text-primary">KES {total.toLocaleString()}</span>
              </div>
            </div>

            {shippingLoading && (
              <p className="text-xs text-foreground/60">Calculating delivery charges...</p>
            )}

            {!shippingLoading && !shippingInfo && pickupLocation && dropoffLocation && (
              <p className="text-xs text-foreground/60">Unable to retrieve delivery charges at this time.</p>
            )}

            {shippingError && (
              <p className="text-xs text-error">{shippingError}</p>
            )}

            {!pickupLocation && (
              <p className="text-xs text-error">Pickup location is missing. Add items from a vendor first.</p>
            )}
          </motion.div>

          {isPharmaceutical && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42 }}
              className="bg-white border border-border rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setIsPrescriptionExpanded(!isPrescriptionExpanded)}
                className="w-full flex items-center justify-between p-4 hover:bg-secondary/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/5 rounded-xl flex items-center justify-center text-primary">
                    <Paperclip className="w-5 h-5" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-foreground">Prescription Instructions</p>
                    <p className="text-xs text-foreground/50 mt-0.5">
                      {prescriptionImages.length > 0
                        ? `${prescriptionImages.length} photo(s) attached`
                        : 'Upload prescription photos (optional)'}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className={`w-5 h-5 text-foreground/45 transition-transform duration-200 ${
                    isPrescriptionExpanded ? 'rotate-90' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {isPrescriptionExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="border-t border-border/60 bg-secondary/10"
                  >
                    <div className="p-4 space-y-4">
                      {/* File Input and click target */}
                      <div className="relative">
                        <input
                          type="file"
                          id="prescription-upload"
                          multiple
                          accept="image/*"
                          onChange={handlePrescriptionFileChange}
                          className="hidden"
                        />
                        <label
                          htmlFor="prescription-upload"
                          className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-primary/50 bg-white rounded-2xl p-6 text-center cursor-pointer transition-all hover:bg-primary/5 group"
                        >
                          <div className="w-12 h-12 rounded-full bg-primary/5 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                            <Upload className="w-5 h-5" />
                          </div>
                          <span className="text-sm font-bold text-foreground">Upload prescription photo</span>
                          <span className="text-xs text-foreground/50 mt-1">
                            Supports PNG, JPG, or WEBP
                          </span>
                        </label>
                      </div>

                      {/* Thumbnail Previews */}
                      {prescriptionPreviews.length > 0 && (
                        <div className="grid grid-cols-4 gap-3 pt-1">
                          {prescriptionPreviews.map((url, index) => (
                            <div
                              key={url}
                              className="relative aspect-square rounded-xl border border-border overflow-hidden bg-white shadow-sm group"
                            >
                              <img
                                src={url}
                                alt={`Prescription ${index + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removePrescriptionImage(index)}
                                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 }}
            className=""
          >
            <label htmlFor="order-notes" className="block text-sm font-semibold text-foreground mb-2">
              Order notes
            </label>
            <textarea
              id="order-notes"
              value={orderNotes}
              onChange={(event) => setOrderNotes(event.target.value)}
              placeholder="Add delivery instructions, substitutions, or any special requests..."
              rows={4}
              className="w-full resize-none rounded-2xl border border-border bg-white px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 outline-none transition-colors focus:border-primary"
            />
            <p className="mt-2 text-xs text-foreground/50">
              Optional. Helpful for delivery or item preferences.
            </p>
          </motion.div>

          {vendorDetails?.payoutInfo && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.47 }}
              className="bg-white border border-border rounded-2xl p-4 hidden"
            >
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 bg-primary/5 rounded-lg flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-primary" />
                </div>
                <span className="text-sm font-semibold text-foreground">Payment Details</span>
              </div>
              
              <div className="space-y-2">
                {vendorDetails.payoutInfo.mode === 'mpesa' && (
                  <div className="flex items-center justify-between py-2">
                    <span className="text-xs text-foreground/60">M-Pesa Phone</span>
                    <span className="text-sm font-medium text-foreground">
                      {vendorDetails.payoutInfo.details.phoneNo}
                    </span>
                  </div>
                )}
                
                {vendorDetails.payoutInfo.mode === 'bank' && (
                  <>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-xs text-foreground/60">Bank Name</span>
                      <span className="text-sm font-medium text-foreground">
                        {vendorDetails.payoutInfo.details.bank}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-xs text-foreground/60">Account Number</span>
                      <span className="text-sm font-medium text-foreground">
                        {vendorDetails.payoutInfo.details.accountNumber}
                      </span>
                    </div>
                  </>
                )}
                
                {vendorDetails.payoutInfo.mode === 'custom' && (
                  <div className="py-2">
                    <p className="text-xs text-foreground/60 mb-1">Payment Instructions</p>
                    <p className="text-sm text-foreground">
                      {vendorDetails.payoutInfo.details.customInstructions || 'Contact vendor for payment details'}
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {pendingOrderInfo ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-primary/5 rounded-2xl p-4 border border-primary/20 shadow-sm space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <p className="text-xs font-bold text-foreground">Order #{pendingOrderInfo.orderNo} Placed (Payment Pending)</p>
                  <p className="text-[11px] text-foreground/70 mt-0.5">
                    Your order was submitted. Complete payment below to finalize.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => triggerPaystackPayment(pendingOrderInfo.orderNo, pendingOrderInfo.orderTotal, pendingOrderInfo.customerInfo)}
                  loading={checkoutLoading}
                  className="flex-1 bg-primary hover:bg-primary/95 text-white font-bold h-12 rounded-xl text-xs shadow-md flex items-center justify-center gap-2"
                >
                  {checkoutLoading ? checkoutLoadingText : (
                    <>
                      <CreditCard className="w-4 h-4" /> Retry Payment
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    setPendingOrderInfo(null);
                    clearCart();
                    setOrderNotes('');
                    setPrescriptionImages([]);
                    setPrescriptionPreviews([]);
                    setShippingInfo(null);
                    await clearPrescriptionImages();
                    void queryClient.invalidateQueries({ queryKey: ['customerLatestOrder'] });
                    void queryClient.invalidateQueries({ queryKey: ['customerPastOrders'] });
                    navigate('/customer/orders');
                  }}
                  className="border-border text-foreground font-semibold h-12 rounded-xl text-xs"
                >
                  View Orders
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="pt-1"
            >
              <Button
                onClick={handleCheckout}
                loading={checkoutLoading}
                disabled={!isCheckoutEnabled}
                className="w-full h-14 bg-primary hover:bg-primary/90 text-white rounded-2xl text-lg font-bold shadow-lg shadow-primary/30 flex items-center justify-center gap-2"
              >
                {checkoutLoading ? checkoutLoadingText : `Checkout • KES ${total.toLocaleString()}`}
              </Button>
            </motion.div>
          )}
        </div>
      </main>
      
      <BottomSheet
        isOpen={showCheckoutDetailsSheet}
        onClose={() => {
          setShowCheckoutDetailsSheet(false);
          setContactNameError('');
          setContactPhoneError('');
        }}
        animate={false}
        title="Confirm your details"
        className="z-100 bottom-0"
        showCloseButton={false}
      >
        <div className="space-y-4 pb-6">
          <p className="text-sm text-foreground/60">
            Please enter your full name and phone number before checkout.
          </p>
          <Input
            label="Full Name"
            placeholder="Enter your full name"
            value={checkoutFullName}
            onChange={(value) => {
              setCheckoutFullName(String(value));
              setContactNameError('');
            }}
            error={contactNameError}
          />
          <Input
            label="Phone Number"
            placeholder="Enter phone number"
            type="tel"
            inputMode="tel"
            value={checkoutPhoneNo}
            onChange={(value) => {
              setCheckoutPhoneNo(String(value));
              setContactPhoneError('');
            }}
            error={contactPhoneError}
          />
          <div className="space-y-3 pt-2">
            <Button
              className="w-full bg-primary text-white font-bold py-3 rounded-2xl"
              onClick={() => {
                const name = checkoutFullName.trim();
                const phone = checkoutPhoneNo.trim();
                let invalid = false;
                if (!name) {
                  setContactNameError('Full name is required.');
                  invalid = true;
                }
                if (!phone) {
                  setContactPhoneError('Phone number is required.');
                  invalid = true;
                } else if (phone.length !== 13) {
                  setContactPhoneError('Phone number must be exactly 13 characters including country code (e.g., 254712345678).');
                  invalid = true;
                }
                if (invalid) {
                  return;
                }
                setShowCheckoutDetailsSheet(false);
                void handleCheckout();
              }}
            >
              Proceed to Checkout
            </Button>
            <Button
              variant="outline"
              className="w-full border-border text-foreground font-semibold py-3 rounded-2xl"
              onClick={() => setShowCheckoutDetailsSheet(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      </BottomSheet>

      <StatusModal
        isOpen={statusSheet.isOpen}
        onClose={() => {
          if (statusSheet.type === 'success' && statusSheet.onAction) {
            statusSheet.onAction();
          } else {
            setStatusSheet((prev) => ({ ...prev, isOpen: false }));
          }
        }}
        type={statusSheet.type}
        title={statusSheet.title}
        message={statusSheet.message}
        onAction={statusSheet.onAction}
      />


      {/* --- Bottom Navigation --- */}
      <BottomNav cartCount={cartCount} />

    </div>
  );
};