import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  FileImage,
  Download,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  Edit2,
  Plus,
  Save,
  X
} from 'lucide-react';
import { Input, Button } from '@stackloop/ui';
import BottomNav from '../../../components/BottomNav';
import CustomSettingsHeader from '@/src/components/layout/CustomSettingsHeader';
import { authApi } from '../../../../lib/api';
import { UserProfile, UserProfileSection } from '../../../types';
import { KYCDocument } from '../../../../lib/types';
import { BASE_URL, TENANT_ID } from '@/config';

const CACHE_KEY = 'vendor_profile_cache';

export const VendorKYCDocuments: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const cached = localStorage.getItem(CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  });
  const [loading, setLoading] = useState(() => {
    return !localStorage.getItem(CACHE_KEY);
  });
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDocData, setEditDocData] = useState<{ documentType: string; serialNumber: string }>({
    documentType: '',
    serialNumber: '',
  });
  const [saving, setSaving] = useState(false);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newDocData, setNewDocData] = useState({ documentType: '', serialNumber: '' });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await authApi.getProfile();
        setProfile(data);
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch (error) {
        console.error('Failed to load compliance documents:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const getDocuments = (): KYCDocument[] => {
    if (!profile) return [];
    const otherInfo = profile.otherInfo || {};
    return (otherInfo as any).documents || [];
  };

  const documents = getDocuments();

  const handleStartEdit = (index: number) => {
    const doc = documents[index];
    setEditingIndex(index);
    setEditDocData({
      documentType: doc.documentType || '',
      serialNumber: doc.serialNumber || '',
    });
  };

  const handleSaveDocument = async (index: number) => {
    if (!profile) return;
    try {
      setSaving(true);
      const updatedDocs = [...documents];
      updatedDocs[index] = {
        ...updatedDocs[index],
        documentType: editDocData.documentType,
        serialNumber: editDocData.serialNumber,
      };

      const otherInfo = profile.otherInfo || {};
      const updatedOtherInfo = {
        ...otherInfo as Record<string, any>,
        documents: updatedDocs,
      };

      const updatedProfile = {
        ...profile,
        otherInfo: updatedOtherInfo,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(updatedProfile));

      await authApi.updateProfile({
        section: UserProfileSection.Documents,
        data: updatedDocs,
      });

      const freshData = await authApi.getProfile();
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      setProfile(freshData);
      setEditingIndex(null);
    } catch (error) {
      console.error('Failed to save document:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDocument = async () => {
    if (!profile || !newDocData.documentType.trim()) return;
    try {
      setSaving(true);
      const newDoc: KYCDocument = {
        documentType: newDocData.documentType,
        serialNumber: newDocData.serialNumber || `DOC-${Date.now()}`,
        files: [],
      };

      const updatedDocs = [...documents, newDoc];

      const otherInfo = profile.otherInfo || {};
      const updatedOtherInfo = {
        ...otherInfo as Record<string, any>,
        documents: updatedDocs,
      };

      const updatedProfile = {
        ...profile,
        otherInfo: updatedOtherInfo,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(updatedProfile));

      await authApi.updateProfile({
        section: UserProfileSection.Documents,
        data: updatedDocs,
      });

      const freshData = await authApi.getProfile();
      localStorage.setItem(CACHE_KEY, JSON.stringify(freshData));
      setProfile(freshData);
      setIsAddingNew(false);
      setNewDocData({ documentType: '', serialNumber: '' });
    } catch (error) {
      console.error('Failed to add document:', error);
    } finally {
      setSaving(false);
    }
  };

  const isImageFile = (fileName: string) => {
    const lower = fileName.toLowerCase();
    return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp');
  };

  // Helper to extract file ID and Name
  const getFileDetails = (file: any): { id: string; name: string } => {
    if (typeof file === 'string') {
      return { id: file, name: `Attachment_${file.slice(0, 8)}` };
    }
    if (file && typeof file === 'object') {
      const id = file.id || file.resourceId || file.name || '';
      const name = file.name || `Attachment_${id.slice(0, 8)}`;
      return { id, name };
    }
    return { id: '', name: 'Attachment' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <p className="text-sm font-semibold text-foreground/50 animate-pulse">Loading compliance documents...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-24">
      <CustomSettingsHeader
        title="KYC & Compliance Documents"
        subtitle="Verify business legality and identity compliance"
        rightContent={
          <Button
            size="sm"
            className="bg-primary hover:bg-primary/90 text-white text-xs font-bold h-8 px-3 flex items-center gap-1"
            onClick={() => setIsAddingNew(true)}
          >
            <Plus className="w-3.5 h-3.5" /> Add Document
          </Button>
        }
      />

      <div className="px-4 space-y-6">
        {/* --- Add New Document Form --- */}
        {isAddingNew && (
          <div className="bg-white rounded-2xl p-4 border border-primary/30 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">Add New Compliance Document</h3>
              <button
                onClick={() => setIsAddingNew(false)}
                className="text-foreground/40 hover:text-foreground p-1 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <Input
              label="Document Type / Title"
              placeholder="e.g. Business Registration Certificate, KRA PIN"
              value={newDocData.documentType}
              onChange={(val) => setNewDocData({ ...newDocData, documentType: String(val) })}
            />
            <Input
              label="Serial Number / Ref Number"
              placeholder="e.g. REG-123456"
              value={newDocData.serialNumber}
              onChange={(val) => setNewDocData({ ...newDocData, serialNumber: String(val) })}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs font-semibold h-8"
                onClick={() => setIsAddingNew(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-primary text-white text-xs font-bold h-8 px-4"
                onClick={handleAddDocument}
                disabled={saving || !newDocData.documentType.trim()}
              >
                {saving ? 'Adding...' : 'Add Document'}
              </Button>
            </div>
          </div>
        )}

        {documents.length === 0 && !isAddingNew ? (
          <div className="bg-white rounded-2xl border border-border/50 p-8 text-center flex flex-col items-center justify-center shadow-sm">
            <AlertCircle className="w-12 h-12 text-foreground/30 mb-3" />
            <p className="text-sm font-semibold text-foreground/60">No compliance documents uploaded yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {documents.map((doc, idx) => {
              const isEditingThis = editingIndex === idx;

              return (
                <div key={doc.serialNumber || idx} className="bg-white rounded-2xl p-4 border border-border/50 shadow-sm space-y-4">
                  {isEditingThis ? (
                    <div className="space-y-3">
                      <Input
                        label="Document Type"
                        value={editDocData.documentType}
                        onChange={(val) => setEditDocData({ ...editDocData, documentType: String(val) })}
                      />
                      <Input
                        label="Serial Number"
                        value={editDocData.serialNumber}
                        onChange={(val) => setEditDocData({ ...editDocData, serialNumber: String(val) })}
                      />
                      <div className="flex justify-end gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs font-semibold h-8"
                          onClick={() => setEditingIndex(null)}
                          disabled={saving}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="bg-primary text-white text-xs font-bold h-8 px-4 flex items-center gap-1"
                          onClick={() => handleSaveDocument(idx)}
                          disabled={saving}
                        >
                          <Save className="w-3.5 h-3.5" />
                          {saving ? 'Saving...' : 'Save Changes'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-foreground">{doc.documentType}</h3>
                          <p className="text-xs text-foreground/40 mt-1">Serial: {doc.serialNumber}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                            <ShieldCheck className="w-3.5 h-3.5" /> Active
                          </span>
                          <button
                            onClick={() => handleStartEdit(idx)}
                            className="p-1.5 hover:bg-secondary rounded-lg text-foreground/60 hover:text-foreground transition-colors"
                            title="Edit Document Info"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {doc.files && (doc.files as any[]).length > 0 && (
                        <div className="space-y-3">
                          {(doc.files as any[]).map((file, fileIdx) => {
                            const { id: fileId, name: fileName } = getFileDetails(file);
                            if (!fileId) return null;

                            const downloadUrl = `${BASE_URL}/resources/download/${fileId}?tenant-id=${TENANT_ID}`;
                            const isImg = isImageFile(fileName) || !fileName.includes('.');

                            return (
                              <div key={fileIdx} className="bg-secondary/35 rounded-xl p-3 border border-border/20 flex items-center justify-between">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {isImg ? (
                                    <FileImage className="w-4 h-4 text-primary shrink-0" />
                                  ) : (
                                    <FileText className="w-4 h-4 text-foreground/60 shrink-0" />
                                  )}
                                  <span className="text-xs font-semibold text-foreground truncate max-w-[180px] sm:max-w-[240px]">
                                    {fileName}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <a
                                    href={downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 hover:bg-secondary rounded-full text-foreground/60 hover:text-foreground transition-colors"
                                    title="Open document"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                  <a
                                    href={downloadUrl}
                                    download={fileName}
                                    className="p-1.5 hover:bg-secondary rounded-full text-primary hover:text-primary/80 transition-colors"
                                    title="Download file"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
};

export default VendorKYCDocuments;
