import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Check,
  UploadCloud,
  Plus,
  X,
  Image as ImageIcon,
  Package,
  DollarSign,
  Trash2,
  AlertCircle
} from 'lucide-react';
import { Button, Select } from '@stackloop/ui';
import { motion, AnimatePresence } from 'motion/react';
import { categoryApi, productApi } from '../../../lib/api';
import { buildProductFormData, createEmptyProductVariant } from '../../../lib/products';
import type { CategoryItem, ProductPayload, ProductVariantPayload } from '../../../lib/types';
import { returnImageUrl } from '../../../config';

const UNITS = [
  'Piece', 'Kilogram (kg)', 'Gram (g)', 'Liter (L)', 'Milliliter (ml)', 'Meter (m)', 'Centimeter (cm)', 'Inch (in)'
];

const RETURN_POLICIES = ['7 Days Return', '14 Days Return', '30 Days Return', 'No Return'];
const RETURN_POLICY_OPTIONS = [{ value: '', label: 'Select return policy' }, ...RETURN_POLICIES.map((policy) => ({ value: policy, label: policy }))];

const STATUSES = ['Active', 'Inactive', 'Out of Stock'];
const STATUS_OPTIONS = STATUSES.map((status) => ({ value: status, label: status }));
const UNIT_OPTIONS = [{ value: '', label: 'Select unit' }, ...UNITS.map((unit) => ({ value: unit, label: unit }))];

// --- Components ---

const StepHeader = ({ number, title, isExpanded, isCompleted, isInvalid, onClick }: any) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center justify-between p-4 rounded-xl transition-colors ${
      isExpanded ? 'bg-gray-50' : 'hover:bg-gray-50'
    }`}
  >
    <div className="flex items-center gap-3">
      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
        isCompleted ? 'bg-primary text-white' : isInvalid ? 'bg-red-200 text-red-700' : 'bg-gray-200 text-gray-500'
      }`}>
        {isCompleted ? <Check className="w-3.5 h-3.5" /> : isInvalid ? <AlertCircle className="w-3.5 h-3.5" /> : number}
      </div>
      <span className={`font-semibold text-sm ${isExpanded || isCompleted ? 'text-foreground' : 'text-foreground/60'}`}>
        {title}
      </span>
    </div>
    <div className="text-foreground/40">
      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
    </div>
  </button>
);

const Modal = ({ isOpen, onClose, title, children }: any) => {
  if (!isOpen) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-background w-full sm:w-100 sm:rounded-2xl rounded-t-2xl max-h-[90vh] flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-foreground">{title}</h3>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100">
            <X className="w-5 h-5 text-foreground/60" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto flex-1">
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
};

type VariantDraft = {
  sku: string;
  barcode: string;
  price: string;
  oldPrice: string;
  stock: string;
  unit: string;
  isNew: boolean;
  active: boolean;
  images: File[];
  attributes: { name: string; value: string }[];
};

const createEmptyVariantDraft = (): VariantDraft => ({
  sku: '',
  barcode: '',
  price: '',
  oldPrice: '',
  stock: '',
  unit: '',
  isNew: true,
  active: true,
  images: [],
  attributes: [],
});

type ProductFormState = {
  name: string;
  category: string;
  brand: string;
  sku: string;
  barcode: string;
  price: string;
  oldPrice: string;
  costPrice: string;
  stock: string;
  unit: string;
  description: string;
  taxCodes: string;
  ingredients: string;
  status: string;
  returnPolicy: string;
  tags: string[];
  returnPolicyMessage: string;
};

const normalizeSkuSeed = (value: string) =>
  value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((part) => part.slice(0, 4))
    .join('-');

const makeSkuSuffix = () => Math.random().toString(36).slice(2, 6).toUpperCase();

const buildProductSku = (name: string, category = '') => {
  const categorySeed = normalizeSkuSeed(category);
  const nameSeed = normalizeSkuSeed(name);
  const parts = ['SKU', categorySeed, nameSeed].filter(Boolean);

  return `${parts.join('-')}-${makeSkuSuffix()}`;
};

const buildVariantSku = (baseSku: string, variantNumber: number) => {
  const seed = normalizeSkuSeed(baseSku) || 'SKU';
  return `${seed}-V${variantNumber}`;
};

const normalizeTag = (value: string) => value.trim().replace(/\s+/g, ' ');

const parseList = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const toNumber = (value: string, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const draftToVariantPayload = (draft: VariantDraft): ProductVariantPayload => ({
  variantID: crypto.randomUUID(),
  sku: draft.sku.trim(),
  barcode: draft.barcode.trim() || '',
  price: toNumber(draft.price),
  oldPrice: toNumber(draft.oldPrice),
  stock: toNumber(draft.stock),
  unit: draft.unit.trim() || undefined,
  isNew: draft.isNew ?? true,
  active: draft.active ?? true,
  images: draft.images,
  attributes: draft.attributes
    .map((attribute) => ({ name: attribute.name.trim(), value: attribute.value.trim() }))
    .filter((attribute) => attribute.name || attribute.value),
});


export const AddProductPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const [originalProduct, setOriginalProduct] = useState<ProductPayload | null>(null);
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [expandedStep, setExpandedStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const [skuTouched, setSkuTouched] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = useState(true);
  
  // Form State
  const [formData, setFormData] = useState<ProductFormState>({
    name: '',
    category: '',
    brand: '',
    sku: '',
    barcode: '',
    price: '',
    oldPrice: '',
    costPrice: '',
    stock: '',
    unit: '',
    description: '',
    taxCodes: '',
    ingredients: '',
    status: 'Active',
    returnPolicy: '',
    tags: [],
    returnPolicyMessage: '',
  });

  // Variant & Media State
  const [mediaImages, setMediaImages] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [variants, setVariants] = useState<ProductVariantPayload[]>([]);
  const [showVariantModal, setShowVariantModal] = useState(false);
  const [currentVariant, setCurrentVariant] = useState<VariantDraft>(createEmptyVariantDraft());

  // Modal States
  const [showAttributeModal, setShowAttributeModal] = useState(false);
  const [selectedAttribute, setSelectedAttribute] = useState<{ name: string; value: string }>({ name: '', value: '' });

  const updateField = <K extends keyof ProductFormState>(field: K, value: ProductFormState[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const removeExistingImage = (index: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    setIsLoadingProduct(true);

    const loadProduct = async () => {
      try {
        const product = await productApi.getProduct(id);
        if (!isMounted || !product) return;

        setOriginalProduct(product);
        const firstVariant = product.variants?.[0];
        const secondaryVariants = (product.variants || []).slice(1);

        // Gather existing images from product variants
        const rawImages: string[] = [];
        (product.variants || []).forEach((v) => {
          (v.images || []).forEach((img) => {
            const strImg = String(img);
            if (strImg && !rawImages.includes(strImg)) {
              rawImages.push(strImg);
            }
          });
        });
        setExistingImages(rawImages);

        setFormData({
          name: product.name || '',
          category: product.category?.[0]?.name || '',
          brand: product.brand || '',
          sku: firstVariant?.sku || '',
          barcode: firstVariant?.barcode || '',
          price: firstVariant?.price !== undefined ? String(firstVariant.price) : '',
          oldPrice: firstVariant?.oldPrice !== undefined ? String(firstVariant.oldPrice) : '',
          costPrice: '',
          stock: firstVariant?.stock !== undefined ? String(firstVariant.stock) : '',
          unit: firstVariant?.unit || '',
          description: product.description || '',
          taxCodes: (product.taxCodes || []).join(', '),
          ingredients: typeof product.info?.ingredients === 'string'
            ? product.info.ingredients
            : Array.isArray(product.info?.ingredients)
            ? product.info.ingredients.join(', ')
            : '',
          status: product.active ? 'Active' : 'Inactive',
          returnPolicy: product.returnPolicy?.isReturnable ? '7 Days Return' : 'No Return',
          tags: product.tags || [],
          returnPolicyMessage: product.returnPolicy?.message || '',
        });
        setSkuTouched(true);
        setVariants(secondaryVariants);
      } catch (err) {
        console.error('Failed to load product for editing:', err);
      } finally {
        if (isMounted) setIsLoadingProduct(false);
      }
    };

    void loadProduct();
    return () => { isMounted = false; };
  }, [id]);

  useEffect(() => {
    if (skuTouched) {
      return;
    }

    const autoSku = buildProductSku(formData.name, formData.category);
    if (!autoSku) {
      return;
    }

    setFormData((prev) => (prev.sku === autoSku ? prev : { ...prev, sku: autoSku }));
  }, [formData.name, formData.category, skuTouched]);

  useEffect(() => {
    let isMounted = true;

    const loadCategories = async () => {
      try {
        const items = await categoryApi.getCategories();
        if (isMounted) {
          setCategories(items);
        }
      } finally {
        if (isMounted) {
          setIsCategoriesLoading(false);
        }
      }
    };

    void loadCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleMediaUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    setMediaImages((prev) => [...prev, ...files]);
    event.target.value = '';
  };

  const removeMediaImage = (index: number) => {
    setMediaImages((prev) => prev.filter((_, currentIndex) => currentIndex !== index));
  };

  const addTagsFromInput = () => {
    const nextTags = parseList(tagInput).map(normalizeTag).filter(Boolean);
    if (nextTags.length === 0) {
      return;
    }

    setFormData((prev) => {
      const existing = new Set(prev.tags.map(normalizeTag));
      const merged = [...prev.tags];

      nextTags.forEach((tag) => {
        if (!existing.has(tag)) {
          existing.add(tag);
          merged.push(tag);
        }
      });

      return { ...prev, tags: merged };
    });
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
  };

  const handleTagInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTagsFromInput();
    }
  };

  const getAutoVariantSku = () => buildVariantSku(formData.sku || formData.name || formData.category, variants.length + 1);

  const openVariantModal = () => {
    setCurrentVariant((prev) =>
      prev.sku.trim()
        ? prev
        : {
            ...prev,
            sku: getAutoVariantSku(),
          }
    );
    setShowVariantModal(true);
  };

  const isVariantDraftEmpty = (draft: VariantDraft) => {
    return (
      !draft.sku && !draft.barcode && !draft.price && !draft.oldPrice && !draft.stock && !draft.unit &&
      draft.images.length === 0 && draft.attributes.length === 0
    );
  };

  const handleSaveVariant = () => {
    const nextVariant = draftToVariantPayload({
      ...currentVariant,
      sku: currentVariant.sku.trim() || getAutoVariantSku(),
    });
    setVariants((prev) => [...prev, nextVariant]);
    setShowVariantModal(false);
    setCurrentVariant(createEmptyVariantDraft());
  };

  const handleDeleteVariant = (index: number) => {
    setVariants((prev) => prev.filter((_, currentIndex) => currentIndex !== index));
  };

  const removeCurrentVariantImage = (index: number) => {
    setCurrentVariant((prev) => ({
      ...prev,
      images: prev.images.filter((_, currentIndex) => currentIndex !== index),
    }));
  };

  const handleSubmit = async () => {
    if (isSubmitting) {
      return;
    }

    setShowValidation(true);

    // collect invalid steps
    const invalidSteps: number[] = [];
    for (let s = 1; s <= 9; s++) {
      if (!isStepValid(s)) invalidSteps.push(s);
    }

    // variant draft partial check (user started a variant but didn't save)
    const draftHasData = !isVariantDraftEmpty(currentVariant);
    if (draftHasData) {
      // consider variant step invalid if draft has data and not saved
      if (variants.length === 0) {
        if (!invalidSteps.includes(9)) invalidSteps.push(9);
      }
    }

    if (invalidSteps.length > 0) {
      setExpandedStep(invalidSteps[0]);
      return;
    }

    setIsSubmitting(true);

    try {
      const autoSku = buildProductSku(formData.name, formData.category);
      const firstVariantFromOrig = originalProduct?.variants?.[0];

      const productVariant: ProductVariantPayload = {
        variantID: firstVariantFromOrig?.variantID || crypto.randomUUID(),
        sku: formData.sku.trim() || autoSku,
        barcode: formData.barcode.trim() || '',
        price: toNumber(formData.price),
        oldPrice: toNumber(formData.oldPrice),
        stock: toNumber(formData.stock),
        unit: formData.unit.trim() || undefined,
        isNew: true,
        active: formData.status === 'Active',
        images: (existingImages.length > 0 || mediaImages.length > 0)
          ? [...existingImages, ...mediaImages]
          : (firstVariantFromOrig?.images || []),
        attributes: firstVariantFromOrig?.attributes || [],
      };

      const variantsToSubmit = [productVariant, ...variants];

      const productPayload: ProductPayload = {
        ...(originalProduct || {}),
        ...(id ? { productID: id } : {}),
        name: formData.name.trim(),
        description: formData.description.trim(),
        brand: formData.brand.trim() || null,
        category: [
          {
            name: formData.category.trim(),
            ...(originalProduct?.category?.[0] || {}),
          },
        ],
        tags: formData.tags,
        returnPolicy: {
          isReturnable: formData.returnPolicy !== 'No Return',
          message:
            formData.returnPolicy === 'No Return'
              ? (formData.returnPolicyMessage.trim() || 'No return reason not provided.')
              : `${formData.returnPolicy || 'Selected'} applies to this product.`,
          ...(originalProduct?.returnPolicy || {}),
        },
        active: formData.status === 'Active',
        taxCodes: parseList(formData.taxCodes),
        info: {
          ingredients: parseList(formData.ingredients),
          ...(originalProduct?.info || {}),
        },
        variants: variantsToSubmit,
      };

      console.log(id ? 'Patching product payload:' : 'Creating product payload:', productPayload);
      const formPayload = buildProductFormData(productPayload);

      if (id) {
        await productApi.updateProduct(id, formPayload);
      } else {
        await productApi.createProduct(formPayload);
      }

      navigate('/vendor/products', { replace: true });
    } catch (err) {
      console.error('Failed to save product:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isStepValid = (step: number) => {
    switch(step) {
      case 1: return mediaImages.length > 0 || existingImages.length > 0;
      case 2: return !!formData.name;
      case 3: return !!formData.sku;
      case 4: return !!formData.price;
      case 5: return !!formData.stock;
      case 7: return !!formData.status;
      case 8: return true;
      default: return true;
    }
  };

  const isMissingRequired = (value: string) => showValidation && !value.trim();
  const isVariantStepInvalid = showValidation && !(variants.length > 0) && !isVariantDraftEmpty(currentVariant);
  const categoryOptions = categories.map((category) => ({ value: category.name, label: category.name }));

  if (isLoadingProduct) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 gap-3">
        <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        <p className="text-sm font-semibold text-foreground/60 animate-pulse">Loading product details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased pb-32">
      {/* Header */}
      <header className="sticky top-0 bg-background/80 backdrop-blur-md z-40 px-4 py-4 border-b border-border/50 flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 rounded-full hover:bg-gray-100">
          <ChevronRight className="w-5 h-5 rotate-180" />
        </button>
        <div className="text-center">
          <h1 className="font-bold text-lg">{isEditMode ? 'Edit Product' : 'Add New Product'}</h1>
          <p className="text-[11px] text-foreground/50">
            {isEditMode ? 'Update product details and save changes.' : 'Add all the details to create a new product.'}
          </p>
        </div>
        <div className="w-8" /> {/* Spacer for balance */}
      </header>

      {/* Content */}
      <div className="px-4 pt-2 space-y-2">
        
        {/* Step 1: Media */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(1) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={1} title="Media" 
            isExpanded={expandedStep === 1} 
            isCompleted={mediaImages.length > 0 || existingImages.length > 0}
            isInvalid={showValidation && !isStepValid(1)}
            onClick={() => setExpandedStep((prev) => (prev === 1 ? 0 : 1))} 
          />
          <AnimatePresence>
            {expandedStep === 1 && (
              <motion.div 
                initial={{ height: 0, opacity: 0 }} 
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="p-4 pt-0 space-y-4">
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleMediaUpload}
                  />
                  
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-primary/30 rounded-xl p-8 flex flex-col items-center justify-center bg-primary/5 text-center hover:bg-primary/10 transition-colors"
                  >
                    <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                      <UploadCloud className="w-6 h-6 text-primary" />
                    </div>
                    <p className="text-sm font-semibold text-foreground">Drag & drop or tap to upload</p>
                    <p className="text-xs text-foreground/50 mt-1">JPG, PNG or WebP (Max. 5MB)</p>
                    <span className="mt-4 text-primary text-xs font-bold flex items-center gap-1">
                      <Plus className="w-3 h-3" /> Add more
                    </span>
                  </button>
                  {(mediaImages.length > 0 || existingImages.length > 0) && (
                    <div className="grid grid-cols-3 gap-3">
                      {existingImages.map((imgId, index) => (
                        <div key={`existing-${imgId}-${index}`} className="relative rounded-lg overflow-hidden border border-border bg-secondary aspect-square">
                          <img src={returnImageUrl(imgId)} alt={`Media ${index + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeExistingImage(index)}
                            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded backdrop-blur-xs font-medium">
                            Saved
                          </span>
                        </div>
                      ))}
                      {mediaImages.map((image, index) => (
                        <div key={`new-${image.name}-${index}`} className="relative rounded-lg overflow-hidden border border-border bg-secondary aspect-square">
                          <img src={URL.createObjectURL(image)} alt={`New Media ${index + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeMediaImage(index)}
                            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <span className="absolute bottom-1 left-1 bg-primary text-white text-[9px] px-1.5 py-0.5 rounded font-medium">
                            New
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 2: Basic Information */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(2) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={2} title="Basic Information" 
            isExpanded={expandedStep === 2} 
            isCompleted={isStepValid(2)}
            isInvalid={showValidation && !isStepValid(2)}
            onClick={() => setExpandedStep((prev) => (prev === 2 ? 0 : 2))} 
          />
          <AnimatePresence>
            {expandedStep === 2 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Product Name <span className="text-error">*</span></label>
                    <input 
                      type="text" 
                      placeholder="Enter product name" 
                      className={`w-full px-3 py-2.5 bg-secondary border rounded-lg text-sm focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all ${
                        isMissingRequired(formData.name) ? 'border-red-400' : 'border-border'
                      }`}
                      value={formData.name}
                      onChange={(e) => updateField('name', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Product Category <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <Select
                      options={categoryOptions}
                      value={formData.category}
                      onChange={(value) => updateField('category', String(value))}
                      placeholder="Select category"
                      hint={isCategoriesLoading ? 'Loading categories...' : categories.length === 0 ? 'No categories available yet. Add one from Categories.' : undefined}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Brand <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <input 
                      type="text" 
                      placeholder="Select or enter brand" 
                      className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                      value={formData.brand}
                      onChange={(e) => updateField('brand', e.target.value)}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 3: Product Identifiers */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(3) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={3} title="Product Identifiers" 
            isExpanded={expandedStep === 3} 
            isCompleted={isStepValid(3)}
            isInvalid={showValidation && !isStepValid(3)}
            onClick={() => setExpandedStep((prev) => (prev === 3 ? 0 : 3))} 
          />
          <AnimatePresence>
            {expandedStep === 3 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">SKU <span className="text-error">*</span></label>
                    <input 
                      type="text" 
                      placeholder="Auto-generated from product name" 
                      className={`w-full px-3 py-2.5 bg-secondary border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none ${
                        isMissingRequired(formData.sku) ? 'border-red-400' : 'border-border'
                      }`}
                      value={formData.sku}
                      onChange={(e) => {
                        setSkuTouched(true);
                        updateField('sku', e.target.value);
                      }}
                    />
                    <p className="mt-1 text-[11px] text-foreground/40">Automatically generated from the product name until you edit it.</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Barcode <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        placeholder="Enter barcode number" 
                        className="flex-1 px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                        value={formData.barcode}
                        onChange={(e) => updateField('barcode', e.target.value)}
                      />
                      <button className="p-2.5 bg-secondary border border-border rounded-lg text-primary hover:bg-gray-100">
                        <ImageIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 4: Pricing */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(4) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={4} title="Pricing" 
            isExpanded={expandedStep === 4} 
            isCompleted={isStepValid(4)}
            isInvalid={showValidation && !isStepValid(4)}
            onClick={() => setExpandedStep((prev) => (prev === 4 ? 0 : 4))} 
          />
          <AnimatePresence>
            {expandedStep === 4 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground mb-1.5 block">Price (KES) <span className="text-error">*</span></label>
                      <input 
                        type="number" 
                        placeholder="Enter price" 
                        className={`w-full px-3 py-2.5 bg-secondary border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none ${
                          isMissingRequired(formData.price) ? 'border-red-400' : 'border-border'
                        }`}
                        value={formData.price}
                        onChange={(e) => updateField('price', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground mb-1.5 block">Old Price <span className="text-foreground/40 font-normal">(Optional)</span></label>
                      <input 
                        type="number" 
                        placeholder="Enter old price" 
                        className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                        value={formData.oldPrice}
                        onChange={(e) => updateField('oldPrice', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 5: Inventory */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(5) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={5} title="Inventory" 
            isExpanded={expandedStep === 5} 
            isCompleted={isStepValid(5)}
            isInvalid={showValidation && !isStepValid(5)}
            onClick={() => setExpandedStep((prev) => (prev === 5 ? 0 : 5))} 
          />
          <AnimatePresence>
            {expandedStep === 5 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Stock Quantity <span className="text-error">*</span></label>
                    <input 
                      type="number" 
                      placeholder="Enter stock quantity" 
                      className={`w-full px-3 py-2.5 bg-secondary border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none ${
                        isMissingRequired(formData.stock) ? 'border-red-400' : 'border-border'
                      }`}
                      value={formData.stock}
                      onChange={(e) => updateField('stock', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Unit <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <Select
                      options={UNIT_OPTIONS}
                      value={formData.unit}
                      onChange={(value) => updateField('unit', String(value))}
                      placeholder="Select unit"
                      className="w-full"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 6: Description */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(6) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={6} title="Description" 
            isExpanded={expandedStep === 6} 
            isCompleted={!!formData.description}
            isInvalid={showValidation && !isStepValid(6)}
            onClick={() => setExpandedStep((prev) => (prev === 6 ? 0 : 6))} 
          />
          <AnimatePresence>
            {expandedStep === 6 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0">
                  <textarea 
                    placeholder="Enter product description..." 
                    className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm min-h-30 focus:ring-1 focus:ring-primary outline-none resize-none"
                    value={formData.description}
                    onChange={(e) => updateField('description', e.target.value)}
                  />
                  <div className="flex items-center justify-between mt-2 text-[10px] text-foreground/40">
                    <span>{formData.description.length}/500</span>
                    <div className="flex gap-3 font-bold">
                      <span>B</span><span>I</span><span>U</span><span>S</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 7: Status & Visibility */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(7) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={7} title="Status" 
            isExpanded={expandedStep === 7} 
            isCompleted={isStepValid(7)}
            isInvalid={showValidation && !isStepValid(7)}
            onClick={() => setExpandedStep((prev) => (prev === 7 ? 0 : 7))} 
          />
          <AnimatePresence>
            {expandedStep === 7 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Status <span className="text-error">*</span></label>
                    <Select
                      options={STATUS_OPTIONS}
                      value={formData.status}
                      onChange={(value) => updateField('status', String(value))}
                      placeholder="Select status"
                      className={`w-full ${isMissingRequired(formData.status) ? 'ring-1 ring-red-400' : ''}`}
                    />
                  </div>
                  
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Return Policy <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <Select
                      options={RETURN_POLICY_OPTIONS}
                      value={formData.returnPolicy}
                      onChange={(value) => updateField('returnPolicy', String(value))}
                      placeholder="Select return policy"
                      className="w-full"
                    />
                    {formData.returnPolicy === 'No Return' && (
                      <div className="mt-3">
                        <label className="text-xs font-semibold text-foreground mb-1.5 block">No Return Message</label>
                        <textarea
                          placeholder="Why is this item not returnable?"
                          className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm min-h-24 focus:ring-1 focus:ring-primary outline-none resize-none"
                          value={formData.returnPolicyMessage}
                          onChange={(e) => updateField('returnPolicyMessage', e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 8: Additional Options */}
        <div className={`bg-white rounded-xl border overflow-hidden ${showValidation && !isStepValid(8) ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={8} title="Additional Options" 
            isExpanded={expandedStep === 8} 
            isCompleted={formData.tags.length > 0 || !!formData.taxCodes || !!formData.ingredients}
            isInvalid={showValidation && !isStepValid(8)}
            onClick={() => setExpandedStep((prev) => (prev === 8 ? 0 : 8))} 
          />
          <AnimatePresence>
            {expandedStep === 8 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Tags <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add a tag and press Enter"
                        className="flex-1 px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={handleTagInputKeyDown}
                      />
                      <Button type="button" variant="outline" onClick={addTagsFromInput} disabled={!tagInput.trim()}>
                        Add
                      </Button>
                    </div>
                    {formData.tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {formData.tags.map((tag) => (
                          <span key={tag} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-foreground">
                            {tag}
                            <button type="button" onClick={() => removeTag(tag)} className="text-foreground/40 hover:text-error">
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Tax Codes <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <input
                      type="text"
                      placeholder="VAT16, FOOD01"
                      className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm focus:ring-1 focus:ring-primary outline-none"
                      value={formData.taxCodes}
                      onChange={(e) => updateField('taxCodes', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 block">Ingredients <span className="text-foreground/40 font-normal">(Optional)</span></label>
                    <textarea
                      placeholder="Chicken, Flour Coating, Herbs & Spices"
                      className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm min-h-24 focus:ring-1 focus:ring-primary outline-none resize-none"
                      value={formData.ingredients}
                      onChange={(e) => updateField('ingredients', e.target.value)}
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step 9: Product Variants */}
        <div className={`bg-white rounded-xl border overflow-hidden ${isVariantStepInvalid ? 'border-red-400' : 'border-border'}`}>
          <StepHeader 
            number={9} title="Product Variants" 
            isExpanded={expandedStep === 9} 
            isCompleted={variants.length > 0}
            isInvalid={isVariantStepInvalid}
            onClick={() => setExpandedStep((prev) => (prev === 9 ? 0 : 9))} 
          />
          <AnimatePresence>
            {expandedStep === 9 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="p-4 pt-0 space-y-4">
                  {variants.length === 0 ? (
                    <div className={`flex flex-col items-center justify-center py-6 text-center border-2 border-dashed rounded-xl ${
                      isVariantStepInvalid ? 'border-red-400' : 'border-border'
                    }`}>
                      <Package className="w-8 h-8 text-foreground/30 mb-2" />
                      <p className="text-sm font-semibold text-foreground/60">No variants added yet</p>
                      <p className="text-xs text-foreground/40 mt-1">Add variants like size, weight, color etc.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {variants.map((variant, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 bg-secondary rounded-lg border border-border">
                          <div className="w-10 h-10 bg-white rounded-md flex items-center justify-center border border-border">
                            {typeof variant.images[0] === 'string' ? (
                              <img src={variant.images[0]} alt="" className="w-full h-full object-cover rounded-md" />
                            ) : (
                              <ImageIcon className="w-5 h-5 text-foreground/30" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-foreground truncate">{variant.sku || 'Variant'}</p>
                            <p className="text-xs text-foreground/50">SKU: {variant.sku}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold text-primary">KES {variant.price}</p>
                            <p className="text-xs text-foreground/50">{variant.stock} in stock</p>
                          </div>
                          <button onClick={() => handleDeleteVariant(index)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button 
                    variant="outline" 
                    className="w-full border-primary/30 text-primary hover:bg-primary/5 font-semibold gap-1"
                    onClick={openVariantModal}
                  >
                    <Plus className="w-4 h-4" /> Add Variant
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>

      {/* Sticky Footer Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur border-t border-border z-30">
        <Button
          className="w-full bg-primary text-white font-bold py-3 rounded-md shadow-lg shadow-primary/20"
          onClick={handleSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting
            ? (isEditMode ? 'Saving Changes...' : 'Creating Product...')
            : (isEditMode ? 'Save Changes' : 'Add Product')}
        </Button>
      </div>

      {/* --- Modals --- */}

      {/* Add Variant Modal */}
      <Modal isOpen={showVariantModal} onClose={() => setShowVariantModal(false)} title="Add Variant">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">SKU <span className="text-error">*</span></label>
              <input
                type="text"
                placeholder="Auto-generated variant SKU"
                className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
                value={currentVariant.sku}
                onChange={(e) => setCurrentVariant({ ...currentVariant, sku: e.target.value })}
              />
              <p className="mt-1 text-[11px] text-foreground/40">You can edit this after it is generated.</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Barcode</label>
              <input
                type="text"
                placeholder="6001234567890"
                className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
                value={currentVariant.barcode}
                onChange={(e) => setCurrentVariant({ ...currentVariant, barcode: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground mb-1.5 block">Variant Images</label>
            <input
              type="file"
              accept="image/*"
              multiple
              className="block w-full text-sm text-foreground/70 file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-white"
              onChange={(event) => {
                const files = Array.from(event.target.files || []);
                setCurrentVariant((prev) => ({ ...prev, images: [...prev.images, ...files] }));
                event.currentTarget.value = '';
              }}
            />
            {currentVariant.images.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-3">
                {currentVariant.images.map((image, index) => (
                  <div key={`${image.name}-${index}`} className="relative rounded-lg overflow-hidden border border-border bg-secondary aspect-square">
                    <img src={URL.createObjectURL(image)} alt={`Variant ${index + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeCurrentVariantImage(index)}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Price (KES) <span className="text-error">*</span></label>
              <input
                type="number"
                className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
                value={currentVariant.price}
                onChange={(e) => setCurrentVariant({ ...currentVariant, price: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Old Price</label>
              <input
                type="number"
                className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
                value={currentVariant.oldPrice}
                onChange={(e) => setCurrentVariant({ ...currentVariant, oldPrice: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Stock Quantity</label>
              <input
                type="number"
                className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
                value={currentVariant.stock}
                onChange={(e) => setCurrentVariant({ ...currentVariant, stock: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground mb-1.5 block">Unit</label>
              <Select
                options={UNIT_OPTIONS}
                value={currentVariant.unit}
                onChange={(value) => setCurrentVariant({ ...currentVariant, unit: String(value) })}
                placeholder="Select unit"
                className="w-full"
              />
            </div>
          </div>
          {/* Hidden: isNew and active default to true */}

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-foreground">Variant Attributes</label>
              <button
                onClick={() => setShowAttributeModal(true)}
                className="text-xs text-primary font-bold flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Add Attribute
              </button>
            </div>
            {currentVariant.attributes.length > 0 ? (
              <div className="space-y-2">
                {currentVariant.attributes.map((attr, idx) => (
                  <div key={`${attr.name}-${idx}`} className="bg-secondary p-3 rounded-lg border border-border">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-foreground">{attr.name}</span>
                      <button
                        type="button"
                        className="text-red-500"
                        onClick={() =>
                          setCurrentVariant((prev) => ({
                            ...prev,
                            attributes: prev.attributes.filter((_, attributeIndex) => attributeIndex !== idx),
                          }))
                        }
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-xs text-foreground/60">{attr.value}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-foreground/40 text-center py-4">No attributes added</p>
            )}
          </div>

        </div>
        <div className="mt-6 pt-4 border-t border-border">
          <Button className="w-full bg-primary text-white font-bold" onClick={handleSaveVariant}>
            Save Variant
          </Button>
        </div>
      </Modal>

      {/* Add Attribute Modal */}
      <Modal isOpen={showAttributeModal} onClose={() => setShowAttributeModal(false)} title="Add Attribute">
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground mb-1.5 block">Attribute Name <span className="text-error">*</span></label>
            <input
              type="text"
              placeholder="Pieces"
              className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
              value={selectedAttribute.name}
              onChange={(e) => setSelectedAttribute({ ...selectedAttribute, name: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-foreground mb-1.5 block">Attribute Value <span className="text-error">*</span></label>
            <input
              type="text"
              placeholder="2"
              className="w-full px-3 py-2.5 bg-secondary border border-border rounded-lg text-sm outline-none"
              value={selectedAttribute.value}
              onChange={(e) => setSelectedAttribute({ ...selectedAttribute, value: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-6 pt-4 border-t border-border">
          <Button
            className="w-full bg-primary text-white font-bold"
            onClick={() => {
              setCurrentVariant((prev) => ({
                ...prev,
                attributes: [
                  ...prev.attributes,
                  {
                    name: selectedAttribute.name,
                    value: selectedAttribute.value,
                  },
                ],
              }));
              setShowAttributeModal(false);
              setSelectedAttribute({ name: '', value: '' });
            }}
          >
            Add Attribute
          </Button>
        </div>
      </Modal>

    </div>
  );
};

export default AddProductPage;