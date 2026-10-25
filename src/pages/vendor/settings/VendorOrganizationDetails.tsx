import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  FileSpreadsheet,
  Globe,
  Briefcase,
  Camera,
  AlertCircle,
} from 'lucide-react';
import { Input, Button, Select } from '@stackloop/ui';
import BottomNav from '../../../components/BottomNav';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { authApi } from '../../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { UserProfile, UserProfileSection } from '../../../types';
import { OrganizationInfo, BusinessType } from '../../../../lib/types';
import { businessTypeOptions } from '../../../lib/vendorOnboarding';
import { BASE_URL, TENANT_ID } from '@/config';

const CACHE_KEY = 'vendor_profile_cache';

export const VendorOrganizationDetails: React.FC = () => {
  const navigate = useNavigate();
  const { updateUser } = useAuth();
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  });
  const [loading, setLoading] = useState(() => {
    return !localStorage.getItem(CACHE_KEY);
  });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState<OrganizationInfo>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      const orgInfo = parsed.organizationInfo || parsed.otherInfo?.organizationInfo || {};
      return {
        name: orgInfo.name || '',
        businessType: orgInfo.businessType || BusinessType.Other,
        registrationNo: orgInfo.registrationNo || '',
        taxIDNumber: orgInfo.taxIDNumber || '',
      };
    }
    return {
      name: '',
      businessType: BusinessType.Other,
      registrationNo: '',
      taxIDNumber: '',
    };
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await authApi.getProfile();
        setProfile(data);
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
        const orgInfo = (data as any).organizationInfo || (data as any).otherInfo?.organizationInfo || {};
        setFormData({
          name: orgInfo.name || '',
          businessType: orgInfo.businessType || BusinessType.Other,
          registrationNo: orgInfo.registrationNo || '',
          taxIDNumber: orgInfo.taxIDNumber || '',
        });
      } catch (error) {
        console.error('Failed to load organization details:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingLogo(true);
      setErrorMsg('');

      const previewUrl = URL.createObjectURL(file);
      setProfile((prev: any) => (prev ? { ...prev, organizationLogo: previewUrl, logo: previewUrl } : null));

      await authApi.updateOrganizationLogo(file);
      const freshData = await authApi.getProfile();
      setProfile(freshData);
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      updateUser(freshData);
    } catch (err: any) {
      console.error('Failed to update organization logo:', err);
      setErrorMsg(err?.message || 'Failed to update organization logo. Please try again.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async () => {
    if (!profile) return;
    try {
      setSaving(true);
      setErrorMsg('');
      const updatedProfile = {
        ...profile,
        organizationInfo: formData,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(updatedProfile));

      await authApi.updateProfile({
        section: UserProfileSection.OrganizationInfo,
        data: formData,
      });

      const freshData = await authApi.getProfile();
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      updateUser(freshData);

      navigate('/vendor/profile');
    } catch (error: any) {
      console.error('Failed to update organization details:', error);
      setErrorMsg(error?.message || 'Failed to update organization details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    navigate('/vendor/profile');
  };

  const profileAny = profile as any;
  const logoId =
    profileAny?.otherInfo?.organizationInfo?.logoURL ??
    profileAny?.otherInfo?.organizationInfo?.logo ??
    profileAny?.organizationInfo?.logoURL ??
    profileAny?.organizationInfo?.logo ??
    profileAny?.organizationLogo ??
    profileAny?.logo ??
    profileAny?.logoURL ??
    profileAny?.otherInfo?.organizationLogo ??
    profileAny?.otherInfo?.logo ??
    '';
  const logoUrl = logoId
    ? (String(logoId).startsWith('http') || String(logoId).startsWith('/')
      ? String(logoId)
      : `${BASE_URL}/resources/download/${logoId}?tenant-id=${TENANT_ID}`)
    : '';

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <p className="text-sm font-semibold text-foreground/50 animate-pulse">Loading organization details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="Organization Details"
        rightContent={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-foreground/60 border-border hover:bg-secondary text-xs font-semibold h-8 px-4"
              onClick={handleCancel}
              disabled={saving}
            >
              Cancel
            </Button>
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

        {/* --- Organization Logo Section --- */}
        <div className="flex flex-col items-center pt-2">
          <div className="relative">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoChange}
            />
            <div className="w-24 h-24 rounded-2xl bg-secondary overflow-hidden border-2 border-border flex items-center justify-center shadow-sm">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Organization Logo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-10 h-10 text-primary/60" />
              )}
            </div>
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadingLogo}
              className="absolute -bottom-1 -right-1 w-8 h-8 bg-primary rounded-full flex items-center justify-center border-2 border-white shadow-sm hover:scale-105 transition-transform"
            >
              {uploadingLogo ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Camera className="w-4 h-4 text-white" />
              )}
            </button>
          </div>
          <p className="text-xs font-semibold text-primary mt-3">
            {uploadingLogo ? 'Updating Logo...' : 'Organization Logo'}
          </p>
        </div>

        {/* --- Form Fields --- */}
        <div className="space-y-4 bg-white rounded-2xl p-4 border border-border/50 shadow-sm">
          {/* Company/Organization Name */}
          <Input
            label="Company Name"
            type="text"
            value={formData.name}
            onChange={(value) => setFormData({ ...formData, name: String(value) })}
            className="w-full"
            placeholder="Enter company name"
            leftIcon={<Building2 className="w-4 h-4 text-foreground/40" />}
          />

          {/* Registration Number */}
          <Input
            label="Registration Number"
            type="text"
            value={formData.registrationNo}
            onChange={(value) => {
              const sanitized = String(value).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
              setFormData({ ...formData, registrationNo: sanitized });
            }}
            className="w-full"
            placeholder="Enter company registration number"
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-foreground/40" />}
          />

          {/* Tax ID Number (KRA PIN) */}
          <Input
            label="Tax ID Number / KRA PIN"
            type="text"
            value={formData.taxIDNumber}
            onChange={(value) => {
              const sanitized = String(value).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
              setFormData({ ...formData, taxIDNumber: sanitized });
            }}
            className="w-full"
            placeholder="Enter tax/KRA PIN"
            leftIcon={<Globe className="w-4 h-4 text-foreground/40" />}
          />

          {/* Business Type */}
          <div>
            <label className="text-xs font-semibold text-foreground/60 mb-2 block">
              Business Type
            </label>
            <Select
              options={businessTypeOptions}
              value={formData.businessType}
              onChange={(value) => setFormData({ ...formData, businessType: String(value) as any })}
            />
          </div>
        </div>
      </div>

      <BottomNav />
    </div>
  );
};

export default VendorOrganizationDetails;
