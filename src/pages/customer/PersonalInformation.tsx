import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  CheckCircle,
  User,
  Phone,
  Mail,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { Input, Button, Badge, Select, DatePicker } from '@stackloop/ui';
import BottomNav from '../../components/BottomNav';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { ImageWithFallback } from '../../components/shared/ImageWithFallback';
import { authApi } from '../../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { UserProfile, UserProfileSection } from '../../types';
import { BASE_URL, TENANT_ID } from '@/config';

const CACHE_KEY = 'customer_profile_cache';

const parseDate = (val?: string | null): Date | undefined => {
  if (!val || typeof val !== 'string' || !val.trim()) return undefined;
  const isoMatch = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    const parsed = new Date(year, month, day);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  const fallback = new Date(val);
  return isNaN(fallback.getTime()) ? undefined : fallback;
};

const formatDateToISO = (date?: Date | null): string => {
  if (!date || isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const PersonalInformation: React.FC = () => {
  const navigate = useNavigate();
  const { user: authUser, updateUser } = useAuth();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        // ignore
      }
    }
    return authUser || null;
  });

  const [loading, setLoading] = useState(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    return !cached && !authUser;
  });

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    const parsed = cached ? JSON.parse(cached) : authUser;
    const anyUser = (parsed as any) || {};
    const otherInfo = anyUser.otherInfo || anyUser.otherData || {};
    return {
      fullName: anyUser.fullName ?? anyUser.name ?? anyUser.username ?? '',
      phoneNumber: anyUser.phoneNo ?? anyUser.phone ?? '',
      email: anyUser.email ?? '',
      dateOfBirth: anyUser.dateOfBirth ?? otherInfo.dateOfBirth ?? '',
      gender: anyUser.gender ?? otherInfo.gender ?? '',
    };
  });

  useEffect(() => {
    let isMounted = true;

    const fetchProfile = async () => {
      try {
        const data = await authApi.getProfile();
        if (!isMounted) return;
        setProfile(data);
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        updateUser(data);

        const dataAny = data as any;
        const otherInfo = dataAny.otherInfo || dataAny.otherData || {};
        setFormData({
          fullName: dataAny.fullName ?? dataAny.name ?? dataAny.username ?? '',
          phoneNumber: dataAny.phoneNo ?? dataAny.phone ?? '',
          email: dataAny.email ?? '',
          dateOfBirth: dataAny.dateOfBirth ?? otherInfo.dateOfBirth ?? '',
          gender: dataAny.gender ?? otherInfo.gender ?? '',
        });
      } catch (error) {
        console.error('Failed to load customer profile details:', error);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMsg('');

      // Optimistic cache update
      if (profile) {
        const updatedProfile = {
          ...profile,
          fullName: formData.fullName,
          phoneNo: formData.phoneNumber,
          phone: formData.phoneNumber,
          email: formData.email,
          dateOfBirth: formData.dateOfBirth,
          gender: formData.gender,
        };
        localStorage.setItem(CACHE_KEY, JSON.stringify(updatedProfile));
        updateUser(updatedProfile as any);
      }

      await authApi.updateProfile({
        section: UserProfileSection.Profile,
        data: {
          fullName: formData.fullName,
          phoneNo: formData.phoneNumber,
          email: formData.email,
          dateOfBirth: formData.dateOfBirth,
          gender: formData.gender,
        },
      });

      const freshData = await authApi.getProfile();
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      updateUser(freshData);

      navigate('/customer/profile');
    } catch (error: any) {
      console.error('Failed to update personal details:', error);
      setErrorMsg(error?.message || 'Failed to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingAvatar(true);
      setErrorMsg('');

      const previewUrl = URL.createObjectURL(file);
      setProfile((prev) => (prev ? { ...prev, avatarUrl: previewUrl } : null));

      await authApi.updateAvatar(file);
      const freshData = await authApi.getProfile();
      setProfile(freshData);
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      updateUser(freshData);
    } catch (err: any) {
      console.error('Failed to update avatar:', err);
      setErrorMsg(err?.message || 'Failed to update avatar. Please try again.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const profileAny = (profile || authUser) as any;
  const avatarId = profileAny?.avatarURL ?? profileAny?.avatarUrl ?? profileAny?.avatar ?? '';
  const avatarUrl = avatarId
    ? (String(avatarId).startsWith('http') || String(avatarId).startsWith('/')
      ? String(avatarId)
      : `${BASE_URL}/resources/download/${avatarId}?tenant-id=${TENANT_ID}`)
    : '';

  const displayName = formData.fullName || profileAny?.username || 'Customer';
  const getAvatarInitials = (name: string) => name.trim().slice(0, 2).toUpperCase() || 'CU';
  const initials = getAvatarInitials(displayName);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <p className="text-sm font-semibold text-foreground/50 animate-pulse">Loading personal details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="Personal Information"
        rightContent={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="bg-primary hover:bg-primary/90 text-white text-xs font-bold h-8 px-5"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        }
      />

      <div className="px-4 space-y-6">
        {errorMsg && (
          <div className="bg-error/10 border border-error/20 rounded-xl p-3 flex items-center gap-2 text-xs text-error">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* --- Profile Photo Section --- */}
        <div className="flex flex-col items-center pt-2">
          <div className="relative">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <div className="w-24 h-24 rounded-full bg-secondary overflow-hidden border-2 border-border flex items-center justify-center">
              {avatarUrl ? (
                <ImageWithFallback
                  src={avatarUrl}
                  fallbackSrc="/placeholder-avatar.webp"
                  alt="Profile"
                  className="w-full h-full object-cover"
                  containerClassName="w-full h-full rounded-full"
                />
              ) : (
                <span className="text-2xl font-bold text-primary">{initials}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="absolute bottom-0 right-0 w-8 h-8 bg-primary rounded-full flex items-center justify-center border-2 border-white shadow-sm hover:scale-105 transition-transform"
            >
              {uploadingAvatar ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Camera className="w-4 h-4 text-white" />
              )}
            </button>
          </div>
          <p className="text-xs font-semibold text-primary mt-3">
            {uploadingAvatar ? 'Updating Photo...' : 'Profile Photo'}
          </p>
        </div>

        {/* --- Form Fields --- */}
        <div className="space-y-4">
          {/* Full Name */}
          <div>
            <div className="relative">
              <Input
                label="Full Name"
                type="text"
                value={formData.fullName}
                onChange={(value) => setFormData({ ...formData, fullName: String(value) })}
                className="w-full"
                placeholder="Enter your full name"
                leftIcon={<User className="w-4 h-4 text-foreground/40" />}
              />
            </div>
          </div>

          {/* Phone Number */}
          <div>
            <div className="relative">
              <Input
                label="Phone Number"
                type="tel"
                value={formData.phoneNumber}
                onChange={(value) => setFormData({ ...formData, phoneNumber: String(value) })}
                className="w-full"
                placeholder="Enter phone number"
                leftIcon={<Phone className="w-4 h-4 text-foreground/40" />}
              />
            </div>
          </div>

          {/* Email Address */}
          <div>
            <div className="relative">
              <Input
                type="email"
                label="Email Address"
                value={formData.email}
                onChange={(value) => setFormData({ ...formData, email: String(value) })}
                className="w-full"
                placeholder="Enter email address"
                leftIcon={<Mail className="w-4 h-4 text-foreground/40" />}
              />
            </div>
          </div>

          {/* Date of Birth */}
          <div>
            <DatePicker
              label="Date of Birth"
              placeholder="Select date of birth"
              value={parseDate(formData.dateOfBirth)}
              onChange={(date) =>
                setFormData((prev) => ({
                  ...prev,
                  dateOfBirth: formatDateToISO(date),
                }))
              }
              maxDate={new Date()}
              className="w-full"
            />
          </div>

          {/* Gender */}
          <div>
            <label className="text-xs font-semibold text-foreground/60 mb-2 block">
              Gender
            </label>
            <div className="relative">
              <Select
                options={[
                  { value: 'Female', label: 'Female' },
                  { value: 'Male', label: 'Male' },
                  { value: 'Other', label: 'Other' },
                  { value: 'Prefer not to say', label: 'Prefer not to say' },
                ]}
                value={formData.gender}
                onChange={(value) => setFormData({ ...formData, gender: String(value) })}
              />
            </div>
          </div>
        </div>

        {/* --- Verification Section --- */}
        <div className="pt-4 border-t border-border/50">
          <h3 className="text-xs font-semibold text-primary uppercase tracking-wider mb-4">
            Verification
          </h3>
          <div className="space-y-4">
            {/* Phone Verification */}
            <div className="flex items-center justify-between p-3 bg-secondary/50 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center">
                  <Phone className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Phone</p>
                  <p className="text-[11px] text-foreground/50">
                    {formData.phoneNumber || 'Not provided'}
                  </p>
                </div>
              </div>
              {formData.phoneNumber ? (
                <Badge
                  variant="success"
                  className="bg-primary/10 text-primary text-[10px] font-bold px-2.5 py-1 rounded-full"
                >
                  <CheckCircle className="w-3 h-3 mr-1 fill-current" />
                  Verified
                </Badge>
              ) : (
                <Badge
                  variant="primary"
                  className="text-[10px] font-medium px-2.5 py-1 rounded-full text-foreground/40"
                >
                  Unlinked
                </Badge>
              )}
            </div>

            {/* Email Verification */}
            <div className="flex items-center justify-between p-3 bg-secondary/50 rounded-xl">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center">
                  <Mail className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Email</p>
                  <p className="text-[11px] text-foreground/50">
                    {formData.email || 'Not provided'}
                  </p>
                </div>
              </div>
              {formData.email ? (
                <Badge
                  variant="success"
                  className="bg-primary/10 text-primary text-[10px] font-bold px-2.5 py-1 rounded-full"
                >
                  <CheckCircle className="w-3 h-3 mr-1 fill-current" />
                  Verified
                </Badge>
              ) : (
                <Badge
                  variant="default"
                  className="text-[10px] font-medium px-2.5 py-1 rounded-full text-foreground/40"
                >
                  Unlinked
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* --- Bottom Navigation --- */}
      <BottomNav />
    </div>
  );
};